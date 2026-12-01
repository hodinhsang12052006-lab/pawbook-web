// Mời thử app Android (cần ≥ 12 người thử 14 ngày): (1) người dùng Android trên Chrome, đã đăng nhập → sau 15 s hiện thẻ
// "Dùng thử app PawNail trên Google Play" → nút dẫn tới /android-beta; "Để sau" → im; (2) /android-beta mở trong Zalo →
// cảnh báo + "Mở bằng Chrome" (intent://); Chrome thật → không cảnh báo. Server QA local only:
//   BASE_URL=http://localhost:3000 node scripts/qa/android_beta_invite_test.mjs
import { chromium } from "playwright";
import { BASE_URL, DEMO_PASSWORD, SEED_TECH, Client, Results } from "./lib.mjs";

const R = new Results("Mời thử app Android");
const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Mobile Safari/537.36";
const ZALO = "Mozilla/5.0 (Linux; Android 13; SM-A536E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Zalo android/12100707";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const host = new URL(BASE_URL).hostname;
const browser = await chromium.launch();
const ctxFor = async (ua, signed) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ua, locale: "vi-VN" });
  if (signed) {
    const c = new Client();
    await c.login(SEED_TECH, DEMO_PASSWORD);
    await ctx.addCookies(Object.entries(c.jar).map(([name, value]) => ({ name, value, domain: host, path: "/" })));
  }
  return ctx;
};
try {
  // 1) thẻ mời trên trang chủ (Android Chrome, đã đăng nhập)
  const a = await ctxFor(CHROME, true);
  const p = await a.newPage();
  await p.goto(BASE_URL + "/vi", { waitUntil: "domcontentloaded" });
  const card = p.locator("[data-install-banner]");
  const shown = await card.waitFor({ timeout: 25000 }).then(() => true).catch(() => false);
  const text = shown ? await card.innerText() : "";
  const href = shown ? await p.locator("[data-beta-cta]").getAttribute("href").catch(() => null) : null;
  R.check("B1", "Android Chrome, đã đăng nhập: sau ~15 s hiện thẻ 'Dùng thử app PawNail trên Google Play' → nút tới /android-beta", shown && /Google Play/.test(text) && !!href && href.includes("/android-beta"), JSON.stringify({ shown, href, text: text.slice(0, 80) }));
  if (shown) {
    await p.getByRole("button", { name: /Để sau|Not now/ }).first().tap();
    const gone = await card.waitFor({ state: "detached", timeout: 3000 }).then(() => true).catch(() => false);
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForTimeout(18000);
    const again = await card.count();
    R.check("B2", "'Để sau' → thẻ đóng, tải lại trang không hiện lại (im 14 ngày)", gone && again === 0, JSON.stringify({ gone, again }));
  }
  await a.close();
  // 2) iPhone Safari: vẫn là hướng dẫn "Thêm vào MH chính", không mời Google Play
  const i = await ctxFor(IPHONE, true);
  const ip = await i.newPage();
  await ip.goto(BASE_URL + "/vi", { waitUntil: "domcontentloaded" });
  const iCard = await ip.locator("[data-install-banner]").waitFor({ timeout: 25000 }).then(() => ip.locator("[data-install-banner]").innerText()).catch(() => "");
  R.check("B3", "iPhone: thẻ là hướng dẫn Thêm vào MH chính, không mời app Google Play", !/Google Play/.test(iCard), iCard.slice(0, 80));
  await i.close();
  // 3) /android-beta trong Zalo vs Chrome
  for (const [kind, ua] of [["zalo", ZALO], ["chrome", CHROME]]) {
    const c = await ctxFor(ua, false);
    const pg = await c.newPage();
    await pg.goto(BASE_URL + "/vi/android-beta", { waitUntil: "networkidle" }).catch(() => {});
    const warn = await pg.locator("[data-beta-inapp]").isVisible().catch(() => false);
    const intent = warn ? await pg.locator("[data-beta-inapp] a[href^='intent://']").getAttribute("href").catch(() => null) : null;
    if (kind === "zalo") R.check("B4", "/android-beta trong Zalo → cảnh báo + 'Mở bằng Chrome' (giữ đúng trang)", warn && !!intent && intent.includes("/vi/android-beta") && intent.includes("package=com.android.chrome"), JSON.stringify({ warn, intent }));
    else R.check("B5", "/android-beta trên Chrome thật → không cảnh báo, 3 bước như cũ", !warn && (await pg.getByText("Tham gia nhóm PawNail Testers").count()) > 0, String(warn));
    await c.close();
  }
} catch (e) {
  R.check("X", "Chạy hết bài", false, String(e?.stack || e));
} finally {
  await browser.close();
}
const sum = R.summary();
process.exit(sum.failed ? 1 : 0);
