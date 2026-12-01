// Đăng ký bằng Facebook / Google: FB lập bằng SĐT (không email) vẫn vào được, không ai đăng ký trước địa chỉ nội bộ để
// chiếm tài khoản, Google trong trình duyệt Zalo / Messenger được nhận ra để hướng dẫn mở Chrome / Safari.
//   npx tsx scripts/qa/social_signup_unit.mts
import { facebookNoEmailAddress, isNoEmailAddress, NO_EMAIL_DOMAIN } from "../../lib/oauthUsers";
import { chromeIntentUrl, isInAppBrowser } from "../../lib/inAppBrowser";

let fail = 0;
const check = (id: string, name: string, ok: boolean, info?: unknown) => {
  console.log(`${ok ? "✅" : "❌"} ${id} ${name}${ok ? "" : ` — ${JSON.stringify(info)}`}`);
  if (!ok) fail++;
};

const a = facebookNoEmailAddress("10229384756");
check("S1", "FB không email → địa chỉ ổn định theo id Facebook, đuôi .invalid (không gửi được thư)", a === `fb.10229384756@${NO_EMAIL_DOMAIN}` && a === facebookNoEmailAddress("10229384756") && isNoEmailAddress(a), a);
check("S2", "id lạ (chữ, rỗng, chèn ký tự) → không tạo địa chỉ", [facebookNoEmailAddress(""), facebookNoEmailAddress("abc"), facebookNoEmailAddress("12@evil.com"), facebookNoEmailAddress("1 2")].every((x) => x === null));
check("S3", "Email thật không bị coi là địa chỉ nội bộ", !isNoEmailAddress("kim@gmail.com") && !isNoEmailAddress(null));

const UA = {
  zalo: "Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Zalo android/12100707 ZaloTheme/light",
  messengerIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/450.0]",
  fbAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/121.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0.0.0;]",
  tiktok: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 musical_ly_32.5.0 BytedanceWebview/d8a21c6",
  chrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Mobile Safari/537.36",
  safari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  pawnailApp: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/121.0 Mobile Safari/537.36 PawNailApp/1.3.2",
};
check("S4", "Zalo / Messenger / Facebook / TikTok → nhận ra trình duyệt nhúng", [UA.zalo, UA.messengerIos, UA.fbAndroid, UA.tiktok].every((u) => isInAppBrowser(u)));
check("S5", "Chrome / Safari thật + app PawNail → không chặn", [UA.chrome, UA.safari, UA.pawnailApp].every((u) => !isInAppBrowser(u)));
const intent = chromeIntentUrl("https://www.bitpawos.com/vi/auth/register?role=client");
check("S6", "Link 'Mở bằng Chrome' giữ đúng trang + có trang dự phòng", intent.startsWith("intent://www.bitpawos.com/vi/auth/register?role=client#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fwww.bitpawos.com%2Fvi%2Fauth%2Fregister%3Frole%3Dclient;end"), intent);

if (fail) {
  console.log(`\n${fail} lỗi`);
  process.exit(1);
}
console.log("\n6/6 PASS");
