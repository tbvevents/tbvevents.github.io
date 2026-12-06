// Nhận biết trình duyệt nhúng trong ứng dụng (Zalo, Messenger, Instagram…).
// Ở đây đăng nhập Google không chạy: Google chặn WebView, còn cửa sổ đăng nhập của Firebase bị đẩy ra
// trình duyệt ngoài / tách bộ nhớ → lỗi "missing initial state". Chỉ còn cách mở trang bằng Chrome/Safari.
// Không import Firebase để dùng được cả ở trang chưa tải xong thư viện.

const ua = navigator.userAgent;

export const isInApp = /FBAN|FBAV|Instagram|Zalo|Line\/|MicroMessenger|TikTok|; wv\)/i.test(ua);
export const isAndroid = /Android/i.test(ua);

/** Android: mở đúng trang này bằng Chrome (intent). iOS không làm được bằng code → trả false. */
export function openInBrowser() {
  if (!isAndroid) return false;
  const { host, pathname, search, hash } = location;
  location.href = `intent://${host}${pathname}${search}${hash}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.href)};end`;
  return true;
}

/** Chép link trang hiện tại. Trả true nếu chép được; không được thì hiện hộp thoại để người dùng tự chép. */
export async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    return true;
  } catch {
    window.prompt('Chép link này rồi dán vào Chrome / Safari:', location.href);
    return false;
  }
}
