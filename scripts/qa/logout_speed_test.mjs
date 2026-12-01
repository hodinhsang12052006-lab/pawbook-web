// Đăng xuất phải mượt: bấm "Đăng xuất" → phản hồi trên màn hình NGAY, về trang chủ khách nhanh, không treo.
// Đo trên máy thường và CPU chậm 4× (điện thoại tầm trung), mỗi chế độ ROUNDS lần (lấy trung vị). CHỈ chạy với server QA local:
//   BASE_URL=http://localhost:3000 node scripts/qa/logout_speed_test.mjs
import { chromium } from "playwright";
import { BASE_URL, Results, registerUser } from "./lib.mjs";

const R = new Results("Đăng xuất mượt");
const ROUNDS = Number(process.env.ROUNDS || 3);
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
let browser;
const runs = [];

async function once(slow) {
  const u = await registerUser({ name: `QA Đăng xuất ${slow}x` });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "vi-VN" });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(BASE_URL + "/auth/login");
  await p.locator("#email").fill(u.body.email);
  await p.locator("#password").fill(u.body.password);
  await p.locator("#password").press("Enter");
  await p.waitForURL((x) => !x.pathname.startsWith("/auth"), { timeout: 30000 });
  await p.goto(BASE_URL + "/vi");
  const menuBtn = p.locator("header button[aria-haspopup='menu']").last();
  await menuBtn.waitFor({ timeout: 20000 });
  await p.waitForLoadState("networkidle").catch(() => {});
  // Mốc thời gian báo thẳng ra ngoài (sống qua lần chuyển trang): phản hồi đầu tiên, trang mới DOM sẵn, tiêu đề hiện
  const t = {};
  let wall0 = 0;
  await p.exposeFunction("__mark", (k, v) => { if (wall0 && t[k] == null) t[k] = v ?? Date.now() - wall0; });
  await p.addInitScript(() => {
    const seen = () => document.querySelector("h1[data-hero-title]") && window.__mark?.("hero");
    document.addEventListener("DOMContentLoaded", () => { window.__mark?.("dom"); seen(); });
    new MutationObserver(seen).observe(document, { childList: true, subtree: true });
  });
  const cdp = await ctx.newCDPSession(p);
  if (slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
  await menuBtn.click();
  const item = p.getByRole("menuitem", { name: /Đăng xuất|Log out/ });
  await item.waitFor({ timeout: 10000 });
  // (gắn SAU khi menu đã mở — không tính cú bấm mở menu) Phản hồi = từ lúc bấm (sự kiện click trong trang) tới khung hình đầu tiên đã vẽ lớp "Đang đăng xuất…" / menu đã đóng —
  // đo bằng đồng hồ của trang (không tính độ trễ của Playwright)
  await p.evaluate(() => {
    let t0 = 0, done = false;
    document.addEventListener("click", () => { if (!t0) t0 = performance.now(); }, { capture: true });
    new MutationObserver(() => {
      if (!t0 || done) return;
      if (document.querySelector("[data-signing-out]") || !document.querySelector("[role=menuitem]")) {
        done = true;
        requestAnimationFrame(() => setTimeout(() => window.__mark("fb", Math.round(performance.now() - t0)), 0));
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  let navAt = 0;
  p.on("framenavigated", (f) => { if (f === p.mainFrame() && !navAt) navAt = Date.now() - wall0; });
  wall0 = Date.now();
  await item.click();
  await p.locator("h1[data-hero-title]").waitFor({ timeout: 30000 });
  const total = Date.now() - wall0;
  const loggedOut = (await (await p.request.get(BASE_URL + "/api/auth/session")).json())?.user == null;
  await ctx.close();
  return { slow, fb: t.fb ?? null, nav: navAt || null, dom: t.dom ?? null, hero: t.hero ?? null, total, loggedOut, errs: errs.length };
}

try {
  browser = await chromium.launch();
  for (const slow of [1, 4]) for (let i = 0; i < ROUNDS; i++) runs.push(await once(slow));
  for (const r of runs) console.log(JSON.stringify(r));
  const pick = (slow, k) => med(runs.filter((r) => r.slow === slow).map((r) => r[k] ?? 99999));
  const n = { fb: pick(1, "fb"), nav: pick(1, "nav"), total: pick(1, "total") };
  const s = { fb: pick(4, "fb"), nav: pick(4, "nav"), total: pick(4, "total") };
  console.log("median", JSON.stringify({ normal: n, slow4x: s }));
  R.check("L1", `Bấm Đăng xuất → phản hồi trên màn hình (trung vị: máy thường ${n.fb} ms ≤ 100, CPU chậm 4× ${s.fb} ms ≤ 300)`, n.fb <= 100 && s.fb <= 300, "");
  R.check("L2", `Bắt đầu chuyển trang (máy thường ${n.nav} ms ≤ 600, CPU chậm 4× ${s.nav} ms ≤ 1300)`, n.nav <= 600 && s.nav <= 1300, "");
  R.check("L3", `Thấy trang chủ khách (máy thường ${n.total} ms ≤ 2000, CPU chậm 4× ${s.total} ms ≤ 4500)`, n.total <= 2000 && s.total <= 4500, "");
  R.check("L4", "Phiên thật sự đã xoá + không lỗi JS", runs.every((r) => r.loggedOut && r.errs === 0), JSON.stringify(runs.map((r) => [r.loggedOut, r.errs])));
} catch (e) {
  R.check("X", "Chạy hết bài", false, String(e?.stack || e));
} finally {
  await browser?.close();
}
const sum = R.summary();
process.exit(sum.failed ? 1 : 0);
