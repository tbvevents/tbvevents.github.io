// Tổng hợp phiếu bình chọn. Phiếu (votes/{msnv}) chỉ admin đọc được để giữ bí mật ai bầu ai,
// nên máy admin (admin.html hoặc stage.html đang đăng nhập Gmail admin) đếm phiếu, cộng phần admin chỉnh tay
// (poll.adjust) rồi ghi kết quả công khai vào polls/{pid}/media/results. Màn hình chính chỉ đọc doc nhỏ này
// → ai cũng xem được, và mỗi người xem chỉ tốn 1 lượt đọc mỗi lần kết quả đổi.
import { collection, doc, getDoc, getDocs, onSnapshot, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { db } from '../firebase.js';
import { normPoll, watchPoll } from './api.js';

const THROTTLE_MS = 1200;   // gộp các phiếu đến dồn dập thành 1 lần ghi
const resultsRef = (pid) => doc(db, 'polls', pid, 'media', 'results');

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
export function tallyOf(poll, real, realBallots) {
  const counts = {};
  for (const c of poll.candidates) counts[c.id] = Math.max(0, (real[c.id] ?? 0) + (Number(poll.adjust?.[c.id]) || 0));
  const vals = Object.values(counts);
  const sum = vals.reduce((a, b) => a + b, 0);
  const ballots = poll.maxPicks === 1 ? sum : Math.max(realBallots, ...vals, 0);
  return { counts, ballots, real: realBallots };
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

  const schedule = () => { if (!timer) timer = setTimeout(flush, THROTTLE_MS); };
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
    watchPoll(pid, (p) => { poll = p; schedule(); }, onError),
    onSnapshot(collection(db, 'polls', pid, 'votes'), (snap) => {
      real = countVotes(snap);
      realBallots = snap.size;
      schedule();
    }, onError),
  ];
  return () => {
    stops.forEach((s) => s());
    clearTimeout(timer);
  };
}
