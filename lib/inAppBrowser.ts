// Trình duyệt NHÚNG trong app chat / mạng xã hội (mở link từ Zalo, Messenger, Facebook, Instagram, TikTok, LINE…).
// Google CHẶN đăng nhập trong các trình duyệt này ("403 disallowed_useragent") — khách Việt hay mở link PawNail từ Zalo /
// Messenger rồi bấm "Tiếp tục với Google" và gặp lỗi. Phát hiện để hướng dẫn mở bằng Chrome / Safari trước.
const IN_APP_RE = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Zalo|Line\/|MicroMessenger|musical_ly|BytedanceWebview|TikTok|; wv\)/i;

export function isInAppBrowser(ua: string = typeof navigator !== "undefined" ? navigator.userAgent : ""): boolean {
  // App PawNail (Capacitor) cũng là WebView nhưng tự xử lý (ẩn nút đăng nhập bên thứ 3)
  if (/PawNailApp/i.test(ua)) return false;
  return IN_APP_RE.test(ua);
}

export const isAndroidUa = (ua: string = typeof navigator !== "undefined" ? navigator.userAgent : "") => /Android/i.test(ua);

/** Android: link "intent://" mở đúng trang này bằng Chrome (không có Chrome → mở trang thường). */
export function chromeIntentUrl(href: string): string {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}
