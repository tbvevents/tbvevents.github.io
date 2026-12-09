// Tổng hợp phiếu bình chọn. Phiếu (votes/{msnv}) chỉ admin đọc được để giữ bí mật ai bầu ai,
// nên máy admin (admin.html hoặc stage.html đang đăng nhập Gmail admin) đếm phiếu, cộng phần admin chỉnh tay
// (poll.adjust) rồi ghi kết quả công khai vào polls/{pid}/media/results. Màn hình chính chỉ đọc doc nhỏ này
// → ai cũng xem được, và mỗi người xem chỉ tốn 1 lượt đọc mỗi lần kết quả đổi.
import { collection, doc, getDoc, getDocs, onSnapshot, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { db } from '../firebase.js';
import { normPoll, watchPoll, voteEndOf } from './api.js';

const THROTTLE_MS = 1200;   // gộp các phiếu đến dồn dập thành 1 lần ghi
const GRACE_MS = 800;       // tự bù: chờ thêm chút sau lúc khoá để phiếu cuối kịp về
const resultsRef = (pid) => doc(db, 'polls', pid, 'media', 'results');

/** Đã tới lúc bù phiếu chưa (chỉ khi cuộc bật tự bù). */
export const fillDue = (poll, now = Date.now()) => poll.autoFill && poll.closeAt && now >= voteEndOf(poll) + GRACE_MS;

/**
 * Tự bù: số phiếu còn thiếu tới trần (maxBallots − số phiếu đang hiện) chia đều cho mọi người.
 * Phần dư chia theo nhóm bằng phiếu từ hạng cao xuống (cả nhóm cùng +1), nhóm nào không đủ thì dừng
 * → không ai vượt ai, ai đang hoà vẫn hoà. Mỗi người nhận tối đa `left` (1 phiếu bù chọn 1 người tối đa 1 lần).
 * Trả về { id: n } (có thể toàn 0).
 */
export function fillOf(poll, base, baseBallots) {
  const fill = {};
  const list = poll.candidates.map((c, i) => ({ id: c.id, i, n: base[c.id] ?? 0 }));
  list.forEach((r) => { fill[r.id] = 0; });
  const left = Math.max(0, poll.maxBallots - baseBallots);
  if (!left || !list.length) return fill;
  const picks = left * Math.min(poll.maxPicks, list.length);
  const q = Math.min(left, Math.floor(picks / list.length));
  list.forEach((r) => { fill[r.id] = q; });
  let rest = q < left ? picks - q * list.length : 0;
  list.sort((a, b) => b.n - a.n || a.i - b.i);
  for (let k = 0; k < list.length && rest > 0;) {
    let e = k;
    while (e < list.length && list[e].n === list[k].n) e++;
    if (e - k > rest) break;
    for (let j = k; j < e; j++) fill[list[j].id]++;
    rest -= e - k;
    k = e;
  }
  return fill;
}

/** Đếm phiếu thật: { id: n } (mỗi phiếu +1 cho từng người được chọn). */
export function countVotes(snap) {
  const c = {};
  snap.forEach((d) => { for (const id of d.data().picks ?? []) c[id] = (c[id] ?? 0) + 1; });
  return c;
}

/**
 * Kết quả hiển thị = phiếu thật + phần chỉnh tay (không âm).
 * ballots dùng để tính %: chọn 1 người thì là tổng số phiếu hiển thị; chọn nhiều thì không nhỏ hơn cột cao nhất.
 */
export function tallyOf(poll, real, realBallots, now = Date.now()) {
  const counts = {};
  for (const c of poll.candidates) counts[c.id] = Math.max(0, (real[c.id] ?? 0) + (Number(poll.adjust?.[c.id]) || 0));
  const ballotsOf = (m) => {
    const vals = Object.values(m);
    return poll.maxPicks === 1 ? vals.reduce((a, b) => a + b, 0) : Math.max(realBallots, ...vals, 0);
  };
  const ballots = ballotsOf(counts);
  if (!fillDue(poll, now)) return { counts, ballots, real: realBallots };
  // tự bù (tuỳ chọn): counts = số cuối, from = số trước khi bù để màn hình chính chạy dần trong 5s cuối
  const fill = fillOf(poll, counts, ballots);
  const final = {};
  for (const id of Object.keys(counts)) final[id] = counts[id] + (fill[id] ?? 0);
  // chọn 1: tổng = số phiếu; chọn nhiều: mọi phiếu còn thiếu coi như đã bầu → tổng = trần
  const filled = poll.maxPicks === 1 ? ballotsOf(final) : Math.max(ballots, poll.maxBallots, ...Object.values(final));
  return { counts: final, ballots: filled, real: realBallots, from: counts, fromBallots: ballots, fill };
}

/** Đọc toàn bộ phiếu một lần và ghi lại kết quả. Trả về { poll, real, realBallots, result }. */
export async function syncOnce(pid) {
  const [ps, vs] = await Promise.all([getDoc(doc(db, 'polls', pid)), getDocs(collection(db, 'polls', pid, 'votes'))]);
  if (!ps.exists()) return null;
  const poll = normPoll(ps.id, ps.data());
  const real = countVotes(vs);
  const result = tallyOf(poll, real, vs.size);
  await setDoc(resultsRef(pid), { ...result, at: serverTimestamp() });
  return { poll, real, realBallots: vs.size, result };
}

/** Theo dõi phiếu + cấu hình, ghi kết quả mỗi khi đổi (đã gộp). Trả về hàm dừng. */
export function startTally(pid, onError = (e) => console.warn(e)) {
  let poll = null;
  let real = null;
  let realBallots = 0;
  let last = '';
  let timer = 0;
  let fillTimer = 0;

  const schedule = () => { if (!timer) timer = setTimeout(flush, THROTTLE_MS); };
  // tự bù: hẹn ghi kết quả ngay sau lúc khoá (không cần chờ phiếu mới đến)
  const armFill = () => {
    clearTimeout(fillTimer);
    fillTimer = 0;
    if (!poll?.autoFill || !poll.closeAt) return;
    const wait = voteEndOf(poll) + GRACE_MS - Date.now();
    if (wait > -60000 && wait < 2 ** 31 - 1) fillTimer = setTimeout(() => { clearTimeout(timer); timer = 0; flush(); }, Math.max(0, wait));
  };
  async function flush() {
    timer = 0;
    if (!poll || !real) return;
    const r = tallyOf(poll, real, realBallots);
    const key = JSON.stringify(r);
    if (key === last) return;
    last = key;
    try {
      await setDoc(resultsRef(pid), { ...r, at: serverTimestamp() });
    } catch (err) {
      last = '';
      onError(err);
    }
  }

  const stops = [
    watchPoll(pid, (p) => { poll = p; armFill(); schedule(); }, onError),
    onSnapshot(collection(db, 'polls', pid, 'votes'), (snap) => {
      real = countVotes(snap);
      realBallots = snap.size;
      schedule();
    }, onError),
  ];
  return () => {
    stops.forEach((s) => s());
    clearTimeout(timer);
    clearTimeout(fillTimer);
  };
}
