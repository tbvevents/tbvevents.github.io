// Mã QR cho link bình chọn: vẽ lên canvas, tải PNG, chia sẻ.
// Thư viện qrcode-generator (MIT, Kazuhiko Arase) tải từ CDN, cố định phiên bản như three / GSAP.
const LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.mjs';
let libP = null;
const loadLib = () => (libP ??= import(LIB).then((m) => m.default));

/** Ma trận QR (mức sửa lỗi M: chịu được logo/vết bẩn nhỏ, vẫn ít ô). */
async function matrix(text) {
  const qrcode = await loadLib();
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return { n, dark: (r, c) => qr.isDark(r, c) };
}

/**
 * Vẽ QR vào canvas, vuông `size` px (theo CSS), có viền trắng 4 ô.
 * Vẽ theo devicePixelRatio để nét trên màn hình lớn / máy chiếu.
 */
export async function drawQr(canvas, text, size) {
  const { n, dark } = await matrix(text);
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cells = n + 8;
  const px = Math.max(1, Math.floor((size * dpr) / cells));
  canvas.width = canvas.height = px * cells;
  canvas.style.width = canvas.style.height = `${size}px`;
  paint(canvas.getContext('2d'), n, dark, px, 0, 0);
}

function paint(ctx, n, dark, px, x0, y0) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(x0, y0, px * (n + 8), px * (n + 8));
  ctx.fillStyle = '#142850';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (dark(r, c)) ctx.fillRect(x0 + (c + 4) * px, y0 + (r + 4) * px, px, px);
  }
}

/** Ảnh PNG để tải / chia sẻ: QR lớn + tiêu đề cuộc bình chọn + link bên dưới. */
export async function qrPng(text, caption) {
  const { n, dark } = await matrix(text);
  const px = 16;
  const side = px * (n + 8);
  const W = side + 80;
  const H = side + 200;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  // dải cầu vồng trên cùng theo concept
  const g = ctx.createLinearGradient(0, 0, W, 0);
  ['#ff3131', '#ff8a1f', '#ffd447', '#2eb34a', '#1e88e5', '#9b4dff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 14);
  paint(ctx, n, dark, px, 40, 40);
  ctx.fillStyle = '#142850';
  ctx.textAlign = 'center';
  ctx.font = '800 34px Montserrat, "Be Vietnam Pro", sans-serif';
  fitText(ctx, caption, W / 2, side + 100, W - 60);
  ctx.font = '500 20px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = 'rgba(20,40,80,.7)';
  fitText(ctx, text, W / 2, side + 150, W - 60);
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}

function fitText(ctx, s, x, y, max) {
  let t = s;
  while (t.length > 4 && ctx.measureText(t).width > max) t = t.slice(0, -2);
  ctx.fillText(t === s ? s : `${t}…`, x, y);
}

/** Tên file an toàn từ tiêu đề. */
export const fileName = (title) => `qr-binh-chon-${String(title).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'yep'}.png`;

export async function downloadQr(text, caption) {
  const blob = await qrPng(text, caption);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName(caption);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Chia sẻ ảnh QR (Web Share API, điện thoại / Windows / macOS); không hỗ trợ ảnh thì chia sẻ link;
 * không có Web Share thì chép link. Trả về 'shared' | 'copied' | 'cancel'.
 */
export async function shareQr(text, caption) {
  try {
    if (navigator.share) {
      const blob = await qrPng(text, caption);
      const file = new File([blob], fileName(caption), { type: 'image/png' });
      const data = navigator.canShare?.({ files: [file] }) ? { files: [file], title: caption, text: `${caption}\n${text}` } : { title: caption, text: caption, url: text };
      await navigator.share(data);
      return 'shared';
    }
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancel';
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
