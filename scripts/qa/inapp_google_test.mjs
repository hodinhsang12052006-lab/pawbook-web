// Mở trang đăng ký trong Zalo (trình duyệt nhúng) → bấm "Tiếp tục với Google" → KHÔNG chuyển sang Google (Google sẽ chặn
// 403 disallowed_useragent) mà hiện hướng dẫn "Mở bằng Chrome" + "Sao chép link". Chrome thật → đi Google bình thường.
// Server QA local chạy với GOOGLE_CLIENT_ID/SECRET giả (chỉ để nút Google hiện):
//   BASE_URL=http://localhost:3000 node scripts/qa/inapp_google_test.mjs
import { chromium } from "playwright";
import { BASE_URL, Results } from "./lib.mjs";

const R = new Results("Google trong Zalo / Messenger");
const ZALO = "Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Zalo android/12100707";
const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Mobile Safari/537.36";
const browser = await chromium.launch();
try {
  for (const [kind, ua] of [["zalo", ZALO], ["chrome", CHROME]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ua, locale: "vi-VN" });
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    let wentToGoogle = false;
    await p.route(/accounts\.google\.com/, (r) => { wentToGoogle = true; r.abort(); });
    await p.goto(BASE_URL + "/vi/auth/register", { waitUntil: "networkidle" }).catch(() => {});
    const btn = p.getByRole("button", { name: /Tiếp tục với Google/ });
    const has = await btn.first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    if (!has) { R.check(`G-${kind}`, `${kind}: có nút Google`, false, "không thấy nút (server chưa bật GOOGLE_CLIENT_ID giả?)"); await ctx.close(); continue; }
    await btn.first().click();
    await p.waitForTimeout(2500);
    const notice = await p.locator("[data-inapp-google]").isVisible().catch(() => false);
    const chromeLink = await p.locator("[data-inapp-google] a[href^='intent://']").getAttribute("href").catch(() => null);
    if (kind === "zalo") {
      R.check("G1", "Zalo: bấm Google → hiện hướng dẫn mở Chrome (không sang Google để bị chặn 403)", notice && !wentToGoogle && !!chromeLink && chromeLink.includes("package=com.android.chrome"), JSON.stringify({ notice, wentToGoogle, chromeLink }));
    } else {
      R.check("G2", "Chrome thật: bấm Google → đi thẳng tới Google, không hiện hướng dẫn", !notice && wentToGoogle, JSON.stringify({ notice, wentToGoogle }));
    }
    R.check(`G3-${kind}`, `${kind}: không lỗi JS`, errs.length === 0, errs.join(" | "));
    await ctx.close();
  }
} catch (e) {
  R.check("X", "Chạy hết bài", false, String(e?.stack || e));
} finally {
  await browser.close();
}
const sum = R.summary();
process.exit(sum.failed ? 1 : 0);
