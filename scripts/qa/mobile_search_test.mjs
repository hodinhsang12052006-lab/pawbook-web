// Điện thoại (390px, đã đăng nhập): nút 🔍 trên thanh đầu → màn tìm kiếm toàn màn hình → gõ tên → thấy người / chủ tiệm →
// bấm → mở trang cá nhân; nút nhắn tin nhanh → vào chat. Khách chưa đăng nhập: không có nút (thanh đầu khách đã chật).
// Máy tính: ô tìm kiếm trên thanh đầu vẫn chạy. Server QA local only:
//   BASE_URL=http://localhost:3000 node scripts/qa/mobile_search_test.mjs
import { chromium } from "playwright";
import { BASE_URL, DEMO_PASSWORD, SEED_TECH, SEED_OWNER, Client, Results } from "./lib.mjs";

const R = new Results("Tìm kiếm trên điện thoại");
const host = new URL(BASE_URL).hostname;
const browser = await chromium.launch();
const owner = new Client();
await owner.login(SEED_OWNER, DEMO_PASSWORD);
const ownerMe = (await owner.req("/api/profile")).data;
const word = String(ownerMe.name || "").split(/\s+/).filter((w) => w.length >= 3).pop() || "Kim";

async function signedCtx(viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, locale: "vi-VN" });
  const c = new Client();
  await c.login(SEED_TECH, DEMO_PASSWORD);
  await ctx.addCookies(Object.entries(c.jar).map(([name, value]) => ({ name, value, domain: host, path: "/" })));
  return ctx;
}

try {
  // 1) Điện thoại, đã đăng nhập
  const ctx = await signedCtx({ width: 390, height: 844 }, true);
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(BASE_URL + "/vi", { waitUntil: "networkidle" }).catch(() => {});
  const btn = p.locator("[data-mobile-search]");
  const hasBtn = await btn.waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
  R.check("S1", "Điện thoại đã đăng nhập: có nút 🔍 trên thanh đầu", hasBtn);
  await btn.tap();
  const sheet = p.locator("[data-search-sheet]");
  await sheet.waitFor({ timeout: 5000 });
  const box = await sheet.boundingBox();
  const focused = await p.evaluate(() => document.activeElement?.getAttribute("type") === "search");
  R.check("S2", "Bấm 🔍 → màn tìm kiếm phủ kín màn hình, con trỏ ở ô nhập (bàn phím bật)", !!box && box.x === 0 && box.y === 0 && Math.round(box.width) === 390 && Math.round(box.height) === 844 && focused, JSON.stringify({ box, focused }));
  // Không có gì đè lên màn tìm kiếm (thanh điều hướng đáy từng nằm trên vì màn tìm kiếm ở trong thanh đầu)
  const onTop = await p.evaluate(() => [[195, 820], [40, 790], [350, 800], [195, 400]].every(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-search-sheet]")));
  R.check("S2b", "Màn tìm kiếm nằm trên cùng — thanh điều hướng đáy không đè lên kết quả", onTop);
  await p.locator("[data-search-sheet] input[type=search]").fill(word);
  const row = p.locator("[data-search-sheet] [role=option]").filter({ hasText: ownerMe.name }).first();
  const found = await row.waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  R.check("S3", `Gõ "${word}" → thấy ${ownerMe.name} (chủ tiệm) trong kết quả`, found, word);
  if (found) {
    await row.tap();
    const went = await p.waitForURL(new RegExp(`/profile/${ownerMe.id}`), { timeout: 15000 }).then(() => true).catch(() => false);
    const closed = (await p.locator("[data-search-sheet]").count()) === 0;
    R.check("S4", "Bấm kết quả → mở trang cá nhân, màn tìm kiếm đóng", went && closed, p.url());
  }
  // nhắn tin nhanh từ kết quả
  await p.goto(BASE_URL + "/vi", { waitUntil: "domcontentloaded" });
  await p.locator("[data-mobile-search]").tap();
  await p.locator("[data-search-sheet] input[type=search]").fill(word);
  const msgBtn = p.locator("[data-search-sheet] [role=option]").filter({ hasText: ownerMe.name }).first().getByRole("button", { name: /Nhắn tin|Message/ });
  if (await msgBtn.waitFor({ timeout: 10000 }).then(() => true).catch(() => false)) {
    await msgBtn.tap();
    const chat = await p.waitForURL(/\/messages/, { timeout: 15000 }).then(() => true).catch(() => false);
    R.check("S5", "Nút nhắn tin nhanh trong kết quả → vào khung chat với người đó", chat, p.url());
  } else R.check("S5", "Nút nhắn tin nhanh trong kết quả", false, "không thấy nút");
  // nút ← đóng
  await p.goto(BASE_URL + "/vi", { waitUntil: "domcontentloaded" });
  await p.locator("[data-mobile-search]").tap();
  await p.getByRole("button", { name: /Đóng tìm kiếm|Close search/ }).tap();
  const gone = await p.locator("[data-search-sheet]").waitFor({ state: "detached", timeout: 3000 }).then(() => true).catch(() => false);
  const scrollOk = await p.evaluate(() => document.documentElement.style.overflow !== "hidden");
  R.check("S6", "Nút ← đóng màn tìm kiếm, trang cuộn lại bình thường", gone && scrollOk, JSON.stringify({ gone, scrollOk }));
  R.check("S7", "Không lỗi JS", errs.length === 0, errs.join(" | "));
  await ctx.close();

  // 2) Khách điện thoại: không có nút (thanh đầu khách đã chật)
  const g = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, locale: "vi-VN" });
  const gp = await g.newPage();
  await gp.goto(BASE_URL + "/vi", { waitUntil: "networkidle" }).catch(() => {});
  const gBtn = await gp.locator("[data-mobile-search]").count();
  const over = await gp.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  R.check("S8", "Khách 360px: không thêm nút, thanh đầu không tràn", gBtn === 0 && over <= 0, JSON.stringify({ gBtn, over }));
  await g.close();

  // 3) Máy tính: ô tìm kiếm thanh đầu vẫn chạy, không có nút 🔍 riêng
  const d = await signedCtx({ width: 1366, height: 900 }, false);
  const dp = await d.newPage();
  await dp.goto(BASE_URL + "/vi", { waitUntil: "networkidle" }).catch(() => {});
  const dBtnVisible = await dp.locator("[data-mobile-search]").isVisible().catch(() => false);
  await dp.locator("header input[type=search]").first().fill(word);
  const dFound = await dp.locator("header [role=option]").filter({ hasText: ownerMe.name }).first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  R.check("S9", "Máy tính: ô tìm kiếm trên thanh đầu vẫn ra kết quả, không hiện nút 🔍 điện thoại", dFound && !dBtnVisible, JSON.stringify({ dFound, dBtnVisible }));
  await d.close();
} catch (e) {
  R.check("X", "Chạy hết bài", false, String(e?.stack || e));
} finally {
  await browser.close();
}
const sum = R.summary();
process.exit(sum.failed ? 1 : 0);
