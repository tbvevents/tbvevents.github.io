// Chống lỗi "lệch phiên bản" sau mỗi lần deploy.
// GitHub Pages cho trình duyệt giữ file 10 phút (max-age=600). Module tải động (scene.js, world/*,
// game mini) không được Ctrl+F5 làm mới, nên máy có thể trộn file mới với file cũ → import lỗi
// (SyntaxError: thiếu export). Khi đó: tải lại mọi file JS/CSS của trang bỏ qua cache, rồi tải lại
// trang đúng 1 lần mỗi phiên tab. File này nhỏ và hiếm khi sửa, để chính nó không bị lệch.

const KEY = 'yep.fresh';

/** Lỗi do nạp module (thiếu export, không tải được file), không phải lỗi WebGL hay mạng Firestore. */
function isModuleError(err) {
  if (!err) return false;
  if (err.name === 'SyntaxError') return true;
  return err.name === 'TypeError' && /module|import/i.test(String(err.message));
}

/**
 * Nếu `err` là lỗi nạp module: làm mới cache rồi tải lại trang, trả về true (trang sắp tải lại).
 * Ngược lại, hoặc đã thử trong phiên tab này, trả về false để nơi gọi tự xử lý tiếp.
 * @returns {Promise<boolean>}
 */
export async function recoverStale(err) {
  try {
    if (!isModuleError(err) || sessionStorage.getItem(KEY)) return false;
    sessionStorage.setItem(KEY, '1');
    const urls = new Set([location.pathname]);
    for (const e of performance.getEntriesByType('resource')) {
      const u = new URL(e.name);
      if (u.origin === location.origin && /\.(m?js|css)$/.test(u.pathname)) urls.add(u.pathname + u.search);
    }
    await Promise.all([...urls].map((u) => fetch(u, { cache: 'reload' }).catch(() => null)));
    console.warn('[YEP] File cũ trong cache, đã làm mới và tải lại trang.', err);
    location.reload();
    return true;
  } catch (e) {
    return false; // sessionStorage bị chặn, trình duyệt quá cũ…
  }
}

/** Gọi khi mọi thứ đã chạy ổn: cho phép tự sửa lại ở lần deploy sau trong cùng phiên tab. */
export function markFresh() {
  try { sessionStorage.removeItem(KEY); } catch (e) { /* bỏ qua */ }
}
