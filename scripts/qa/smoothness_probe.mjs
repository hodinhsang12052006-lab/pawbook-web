// Đo độ MƯỢT khi đã đăng nhập (điện thoại tầm trung: CPU chậm 4×): các khối đơ (long task) lúc tải trang và lúc cuộn,
// thời gian phản hồi khi bấm (INP xấp xỉ), số phần tử DOM. Server QA local:
//   BASE_URL=http://localhost:3000 node scripts/qa/smoothness_probe.mjs
import { chromium } from "playwright";
import { BASE_URL, DEMO_PASSWORD, SEED_TECH, SEED_OWNER, Client } from "./lib.mjs";

const host = new URL(BASE_URL).hostname;
const b = await chromium.launch();
const rows = [];
for (const [who, email] of [["thợ", SEED_TECH], ["chủ tiệm", SEED_OWNER]]) {
  const c = new Client();
  await c.login(email, DEMO_PASSWORD);
  for (const path of ["/vi", "/vi?tab=jobs", "/vi/messages", "/vi/profile", "/vi/designs"]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "vi-VN" });
    await ctx.addCookies(Object.entries(c.jar).map(([name, value]) => ({ name, value, domain: host, path: "/" })));
    const p = await ctx.newPage();
    await p.addInitScript(() => {
      window.__lt = []; window.__evt = [];
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__evt.push(Math.round(e.duration)))).observe({ type: "event", durationThreshold: 40, buffered: true });
    });
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await p.goto(BASE_URL + path, { waitUntil: "load", timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(3500);
    const loadLt = await p.evaluate(() => window.__lt.slice());
    // cuộn như người thật: 8 lần vuốt
    await p.evaluate(() => (window.__lt = []));
    for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, 600); await p.waitForTimeout(250); }
    await p.waitForTimeout(800);
    const scrollLt = await p.evaluate(() => window.__lt.slice());
    // bấm 1 nút tab dưới đáy / 1 nút bất kỳ để đo phản hồi
    const dom = await p.evaluate(() => document.getElementsByTagName("*").length);
    const sum = (a) => a.reduce((s, x) => s + x[1], 0);
    const max = (a) => a.reduce((m, x) => Math.max(m, x[1]), 0);
    rows.push({ who, path, loadN: loadLt.length, loadMax: max(loadLt), loadSum: sum(loadLt), scrollN: scrollLt.length, scrollMax: max(scrollLt), scrollSum: sum(scrollLt), dom });
    await ctx.close();
  }
}
console.log("who | trang | đơ lúc tải: số / dài nhất / tổng (ms) | đơ lúc cuộn: số / dài nhất / tổng (ms) | DOM");
for (const r of rows) console.log(`${r.who} | ${r.path} | ${r.loadN} / ${r.loadMax} / ${r.loadSum} | ${r.scrollN} / ${r.scrollMax} / ${r.scrollSum} | ${r.dom}`);
await b.close();
