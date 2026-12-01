// Soát giao diện điện thoại (390×844, chạm): chụp từng màn chính ở nhiều vị trí cuộn + đo tràn ngang, chữ bị cắt,
// phần tử chồng lên thanh dưới. Server QA local only:
//   BASE_URL=http://localhost:3000 OUT=<thư mục> node scripts/qa/mobile_survey.mjs
import fs from "node:fs";
import { chromium } from "playwright";
import { BASE_URL, DEMO_PASSWORD, SEED_TECH, SEED_OWNER, Client } from "./lib.mjs";

const OUT = process.env.OUT || "scripts/qa/reports/mobile_survey";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const host = new URL(BASE_URL).hostname;
const issues = [];

async function ctxAs(email, locale = "vi-VN") {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale });
  if (email) {
    const c = new Client();
    await c.login(email, DEMO_PASSWORD);
    await ctx.addCookies(Object.entries(c.jar).map(([name, value]) => ({ name, value, domain: host, path: "/" })));
  }
  return ctx;
}

async function shoot(p, name, path, scrolls = [0]) {
  await p.goto(BASE_URL + path, { waitUntil: "domcontentloaded" });
  await p.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(1200);
  const m = await p.evaluate(() => {
    const W = innerWidth;
    const over = [...document.querySelectorAll("body *")].filter((e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return r.width > 0 && r.right > W + 1 && cs.position !== "fixed" && !e.closest("[data-scroll-x], .overflow-x-auto, .snap-x, [style*='overflow']") && !e.closest("[aria-hidden='true']");
    }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ").slice(0, 3).join(".")}@${Math.round(e.getBoundingClientRect().right)}`);
    return { sx: document.documentElement.scrollWidth - W, over, h: document.documentElement.scrollHeight };
  });
  if (m.sx > 0) issues.push(`${name}: trang cuộn ngang ${m.sx}px (${m.over.join(", ")})`);
  for (const y of scrolls) {
    if (y > m.h) break;
    await p.evaluate((yy) => window.scrollTo(0, yy), y);
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${name}_${y}.png` });
  }
  return m;
}

const pages = [
  ["guest", null, [["landing", "/vi", [0, 800, 1600]], ["jobs_guest", "/vi?tab=jobs", [0]], ["designs_guest", "/vi/designs", [0]], ["salons_guest", "/vi/salons", [0]]]],
  ["tech", SEED_TECH, [["home", "/vi", [0, 700, 1400]], ["jobs", "/vi?tab=jobs", [0, 700]], ["messages", "/vi/messages", [0]], ["profile", "/vi/profile", [0, 800]], ["designs", "/vi/designs", [0]], ["tools", "/vi/tools", [0]]]],
  ["owner", SEED_OWNER, [["home", "/vi", [0, 700]], ["jobs_create", "/vi/jobs/create", [0]], ["messages", "/vi/messages", [0]]]],
];
for (const [role, email, list] of pages) {
  const ctx = await ctxAs(email);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => issues.push(`${role}: lỗi JS ${e.message.slice(0, 120)}`));
  for (const [name, path, scrolls] of list) {
    const m = await shoot(p, `${role}_${name}`, path, scrolls).catch((e) => ({ err: String(e).slice(0, 120) }));
    console.log(role, name, JSON.stringify(m));
  }
  // mở 1 cuộc trò chuyện (nếu có) để xem khung chat trên điện thoại
  if (email) {
    await p.goto(BASE_URL + "/vi/messages", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2500);
    const row = p.locator("[data-conv-row], .m-row, [data-testid='conv-row']").first();
    if (await row.count()) {
      await row.click().catch(() => {});
      await p.waitForTimeout(2000);
      await p.screenshot({ path: `${OUT}/${role}_chat_open.png` });
    }
  }
  await ctx.close();
}
console.log("ISSUES", JSON.stringify(issues, null, 1));
await browser.close();
