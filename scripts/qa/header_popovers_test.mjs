// Điện thoại 360 / 390px: MỌI bảng bật ra từ thanh đầu (ngôn ngữ, thông báo, menu tài khoản) phải nằm trọn trong màn hình
// (12/2026: bảng ngôn ngữ tràn mép trái 64–94px ở trang chủ khách → "mất 1 góc", không chọn được) và chọn được thật.
// Server QA local only:  BASE_URL=http://localhost:3000 node scripts/qa/header_popovers_test.mjs
import { chromium } from "playwright";
import { BASE_URL, DEMO_PASSWORD, SEED_TECH, Client, Results } from "./lib.mjs";

const R = new Results("Bảng bật ra ở thanh đầu (điện thoại)");
const host = new URL(BASE_URL).hostname;
const browser = await chromium.launch();
const out = [];
const inView = (r, vw) => r && r.left >= 8 && r.right <= vw - 8 && r.width > 120;
// Tấm phủ hết bề ngang (bảng thông báo trên điện thoại là sheet toàn màn hình) cũng là "nằm trọn"
const inViewOrSheet = (r, vw) => r && ((r.left === 0 && r.right === vw) || inView(r, vw));

async function popRect(p) {
  return p.evaluate(() => {
    const cands = [...document.querySelectorAll("header [role=listbox], header [role=menu], header [role=dialog], [data-notif-panel], header .absolute")]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 150 && r.height > 80 && getComputedStyle(e).visibility !== "hidden"; });
    const e = cands[cands.length - 1];
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), role: e.getAttribute("role") || e.className.slice(0, 40) };
  });
}

try {
  for (const signedIn of [false, true]) {
    for (const vw of [360, 390]) {
      const ctx = await browser.newContext({ viewport: { width: vw, height: 800 }, isMobile: true, hasTouch: true, locale: "vi-VN" });
      if (signedIn) {
        const c = new Client();
        await c.login(SEED_TECH, DEMO_PASSWORD);
        await ctx.addCookies(Object.entries(c.jar).map(([name, value]) => ({ name, value, domain: host, path: "/" })));
      }
      const p = await ctx.newPage();
      await p.goto(BASE_URL + "/vi", { waitUntil: "networkidle" }).catch(() => {});
      await p.waitForTimeout(1200);
      const who = signedIn ? "đã đăng nhập" : "khách";
      // 1) ngôn ngữ
      await p.locator("header [data-locale-toggle]").first().tap();
      await p.waitForTimeout(500);
      const lang = await popRect(p);
      out.push({ who, vw, what: "ngôn ngữ", ...lang });
      R.check(`L-${signedIn ? "u" : "g"}${vw}`, `${who} ${vw}px: bảng ngôn ngữ nằm trọn màn hình`, inView(lang, vw), JSON.stringify(lang));
      // chọn English thật sự đổi được
      if (!signedIn && vw === 360) {
        await p.getByRole("option", { name: /English/ }).first().tap();
        // đổi ngôn ngữ tải lại trang → chờ trang mới xong rồi mới đọc
        await p.waitForTimeout(1500);
        await p.waitForLoadState("load").catch(() => {});
        let lang2 = null;
        for (let i = 0; i < 10 && lang2 !== "en"; i++) {
          lang2 = await p.evaluate(() => document.documentElement.lang).catch(() => null);
          if (lang2 !== "en") await p.waitForTimeout(500);
        }
        R.check("L-pick", "Khách 360px: chọn English → trang đổi sang tiếng Anh", lang2 === "en", lang2);
      } else {
        await p.keyboard.press("Escape").catch(() => {});
        await p.locator("body").tap({ position: { x: 5, y: 600 } }).catch(() => {});
        await p.waitForTimeout(300);
      }
      if (signedIn) {
        // 2) chuông thông báo
        const bell = p.locator("header button[aria-label*='hông báo'], header button[aria-label*='otification']").first();
        if (await bell.count()) {
          await bell.tap(); await p.waitForTimeout(700);
          const n = await popRect(p);
          out.push({ who, vw, what: "thông báo", ...n });
          R.check(`N-${vw}`, `${who} ${vw}px: bảng thông báo nằm trọn màn hình (hoặc sheet phủ ngang)`, inViewOrSheet(n, vw), JSON.stringify(n));
          await p.locator("body").tap({ position: { x: 5, y: 700 } }).catch(() => {}); await p.waitForTimeout(300);
        }
        // 3) menu tài khoản
        // điện thoại: tài khoản nằm ở tab "Hồ sơ" dưới đáy — nút menu tài khoản trên thanh đầu có thể ẩn
        const acc = p.locator("header button[aria-haspopup='menu']:visible").last();
        if (await acc.count()) {
          await acc.tap(); await p.waitForTimeout(500);
          const a = await popRect(p);
          out.push({ who, vw, what: "tài khoản", ...a });
          R.check(`A-${vw}`, `${who} ${vw}px: menu tài khoản nằm trọn màn hình`, inView(a, vw), JSON.stringify(a));
        }
      }
      await ctx.close();
    }
  }
} catch (e) {
  R.check("X", "Chạy hết bài", false, String(e?.stack || e));
} finally {
  console.log(JSON.stringify(out));
  await browser.close();
}
const sum = R.summary();
process.exit(sum.failed ? 1 : 0);
