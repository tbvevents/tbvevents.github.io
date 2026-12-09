// Bình chọn: đọc cấu hình cuộc bình chọn, đăng nhập ẩn danh và gửi phiếu.
// Mọi kiểm tra thật sự (giờ mở cổng, MSNV, số người được chọn, 1 phiếu / MSNV) nằm ở firestore.rules.
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { doc, getDoc, getDocs, collection, onSnapshot, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { app, db } from '../firebase.js';
import { VOTE } from '../world/palette.js';

export const auth = getAuth(app);

/** Màu của ứng viên thứ i (theo thứ tự trong cấu hình). */
export const colorOf = (i) => VOTE[i % VOTE.length];

/** Link bình chọn cho điện thoại (mã QR trỏ tới đây). */
export const voteUrl = (pid) => new URL(`vote.html?p=${encodeURIComponent(pid)}`, location.href).href;

/** id cuộc bình chọn trong URL (?p=…). */
export const pidFromUrl = () => new URLSearchParams(location.search).get('p') || '';

/** Đợi Firebase khôi phục phiên đăng nhập; chưa có ai thì đăng nhập ẩn danh. Trả về user. */
export function ensureUser() {
  return new Promise((resolve, reject) => {
    const stop = onAuthStateChanged(auth, (u) => {
      stop();
      if (u) resolve(u);
      else signInAnonymously(auth).then((c) => resolve(c.user), reject);
    }, reject);
  });
}

/** Thời gian còn lại dạng "1:02:03" / "4:05". */
export function fmtLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const ms = (ts) => (ts?.toMillis ? ts.toMillis() : null);

/** Chuẩn hoá doc poll: openAt / closeAt thành mili-giây (null nếu chưa đặt). */
export function normPoll(id, data) {
  const maxBallots = Math.max(0, Math.floor(Number(data.maxBallots) || 0));
  return {
    id,
    title: data.title ?? { vi: '', en: '' },
    candidates: data.candidates ?? [],
    maxPicks: data.maxPicks ?? 1,
    topN: data.topN ?? 3,
    barN: data.barN ?? 3,        // "Trên bục": số người có cột trên bảng vinh danh
    openAt: ms(data.openAt),
    closeAt: ms(data.closeAt),
    adjust: data.adjust ?? {},   // { id: số phiếu cộng / trừ tay } do admin chỉnh
    requireMsnv: data.requireMsnv !== false,   // mặc định bật; tắt = ai cũng bầu được, mỗi máy 1 phiếu
    maxBallots,                                // trần tổng số phiếu; 0 = không giới hạn
    autoFill: data.autoFill === true && maxBallots > 0,   // tuỳ chọn, mặc định tắt: khoá 5s cuối + bù phiếu còn thiếu
  };
}

/** Tự bù phiếu: khoá bầu trên điện thoại trước giờ đóng bấy nhiêu ms (khớp duration.value(5, 's') trong rules). */
export const LOCK_MS = 5000;

/** Giờ ngừng nhận phiếu: bật tự bù thì sớm hơn giờ đóng LOCK_MS, còn lại đúng giờ đóng. */
export const voteEndOf = (poll) => (poll.autoFill && poll.closeAt ? poll.closeAt - LOCK_MS : poll.closeAt);

/** Điện thoại còn được bầu không (màn hình chính vẫn dùng phaseOf, đếm tới giờ đóng). */
export const votingOpen = (poll, now = Date.now()) =>
  Boolean(poll.openAt && poll.closeAt) && now >= poll.openAt && now < voteEndOf(poll);

/** Trạng thái theo giờ: 'draft' (chưa đặt giờ) | 'waiting' | 'open' | 'closed'. */
export function phaseOf(poll, now = Date.now()) {
  if (!poll.openAt || !poll.closeAt) return 'draft';
  if (now < poll.openAt) return 'waiting';
  if (now < poll.closeAt) return 'open';
  return 'closed';
}

/** Theo dõi cấu hình cuộc bình chọn (doc nhỏ, không có ảnh). cb(null) nếu không có. */
export const watchPoll = (pid, cb, onError) =>
  onSnapshot(doc(db, 'polls', pid), (s) => cb(s.exists() ? normPoll(s.id, s.data()) : null), onError);

/** Ảnh ứng viên: { id: dataURL }. Chia trong media/images, images-1, images-2… (mỗi doc ≤ 1 MiB). */
export async function getImages(pid) {
  const snap = await getDocs(collection(db, 'polls', pid, 'media'));
  const imgs = {};
  snap.forEach((d) => { if (d.id.startsWith('images')) Object.assign(imgs, d.data().imgs ?? {}); });
  return imgs;
}

/**
 * Theo dõi kết quả công khai (polls/{pid}/media/results), do máy admin tổng hợp (xem tally.js).
 * cb({ counts: { id: n }, ballots, real, from?, fill? }) — chưa có doc thì counts rỗng.
 * from / fill chỉ có khi cuộc bật tự bù và đã tới lúc bù: from = số trước khi bù, counts = số cuối.
 */
export const watchResults = (pid, cb, onError) =>
  onSnapshot(doc(db, 'polls', pid, 'media', 'results'), (s) => {
    const d = s.exists() ? s.data() : {};
    cb({ counts: d.counts ?? {}, ballots: d.ballots ?? 0, real: d.real ?? 0, from: d.from ?? null, fill: d.fill ?? null, fromBallots: d.fromBallots ?? 0 });
  }, onError);

/** Nền màn hình chính: polls/{pid}/media/theme { bg, css, dim, fit }. */
const normTheme = (d = {}) => ({
  bg: typeof d.bg === 'string' ? d.bg : '',
  css: typeof d.css === 'string' ? d.css : '',
  dim: Math.min(0.8, Math.max(0, Number(d.dim) || 0)),
  fit: d.fit === 'contain' ? 'contain' : 'cover',
});

export const getTheme = (pid) =>
  getDoc(doc(db, 'polls', pid, 'media', 'theme')).then((s) => normTheme(s.exists() ? s.data() : {}));

export const watchTheme = (pid, cb, onError) =>
  onSnapshot(doc(db, 'polls', pid, 'media', 'theme'), (s) => cb(normTheme(s.exists() ? s.data() : {})), onError);

/** MSNV mà máy này đã dùng để bầu trong cuộc này (null nếu chưa bầu). */
export async function myVote(pid, uid) {
  const s = await getDoc(doc(db, 'polls', pid, 'voters', uid));
  return s.exists() ? s.data().msnv : null;
}

/** Họ tên của MSNV, hoặc null nếu không có trong danh sách. */
export async function lookupName(msnv) {
  const s = await getDoc(doc(db, 'employees', msnv));
  return s.exists() ? s.data().name : null;
}

/** Gửi phiếu: một batch để rules kiểm tra chéo phiếu (votes/msnv) và máy bầu (voters/uid). */
export async function castVote(pid, msnv, picks) {
  const uid = auth.currentUser.uid;
  const batch = writeBatch(db);
  batch.set(doc(db, 'polls', pid, 'votes', msnv), { picks, uid, at: serverTimestamp() });
  batch.set(doc(db, 'polls', pid, 'voters', uid), { msnv, at: serverTimestamp() });
  await batch.commit();
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export { esc };

/** Ảnh ứng viên dạng HTML; chưa có ảnh thì hiện chữ cái đầu trên nền màu của người đó. */
export function avatarHtml(c, i, imgs, cls = 'vt-ava') {
  const src = imgs[c.id];
  const initial = esc((c.name || '?').trim().charAt(0).toUpperCase());
  return src
    ? `<span class="${cls}" style="--c:${colorOf(i)}"><img src="${src}" alt="" loading="lazy" decoding="async" /></span>`
    : `<span class="${cls} is-empty" style="--c:${colorOf(i)}" aria-hidden="true">${initial}</span>`;
}
