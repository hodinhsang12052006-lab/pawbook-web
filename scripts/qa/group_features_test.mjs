// NHÓM chat "xịn": thành viên + online, lịch làm việc, họp video nhóm (mesh, tối đa 8). Bảo mật: người ngoài nhóm bị chặn
// ở MỌI API. CHỈ chạy với server QA local + Pusher giả (NEXT_PUBLIC_PUSHER_TEST_WS):
//   BASE_URL=http://localhost:3000 node scripts/qa/group_features_test.mjs
import { chromium } from "playwright";
import { BASE_URL, Client, Results, registerUser } from "./lib.mjs";

const R = new Results("Nhóm: thành viên · lịch làm việc · họp nhóm");
const errors = [];
let browser;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

try {
  const [a, b, c, d] = await Promise.all([
    registerUser({ name: "QA Nhóm An", role: "OWNER" }),
    registerUser({ name: "QA Nhóm Bình" }),
    registerUser({ name: "QA Nhóm Chi" }),
    registerUser({ name: "QA Người Ngoài" }),
  ]);
  for (const u of [a, b, c, d]) await u.client.login(u.body.email, u.body.password);
  const g = await a.client.req("/api/conversations", { method: "POST", json: { isGroup: true, name: "QA Nhóm tiệm Sunny", participantIds: [b.client.userId, c.client.userId] } });
  const gid = g.data.id;
  R.check("G0", "Chủ tiệm tạo nhóm nhân viên 3 người", g.status < 300 && !!gid && g.data.participants?.length === 3, g.status);

  // ---------- Lịch làm việc (API + quyền) ----------
  const day = iso(today);
  const s1 = await b.client.req(`/api/groups/${gid}/shifts`, { method: "POST", json: { date: day, start: "09:00", end: "17:00", userId: c.client.userId, note: "Trực tin nhắn khách" } });
  const bad = await Promise.all([
    b.client.req(`/api/groups/${gid}/shifts`, { method: "POST", json: { date: day, start: "17:00", end: "09:00", userId: c.client.userId } }),
    b.client.req(`/api/groups/${gid}/shifts`, { method: "POST", json: { date: "29/11/2026", start: "09:00", end: "10:00", userId: c.client.userId } }),
    b.client.req(`/api/groups/${gid}/shifts`, { method: "POST", json: { date: day, start: "09:00", end: "10:00", userId: d.client.userId } }),
  ]);
  const list = await c.client.req(`/api/groups/${gid}/shifts?from=${day}&days=7`);
  R.check("S1", "Thành viên thêm ca cho thành viên khác → 201; giờ ngược / ngày sai / người ngoài nhóm làm ca → 400; cả nhóm thấy ca",
    s1.status === 201 && bad.every((r) => r.status === 400) && list.data.shifts?.some((s) => s.id === s1.data.id && s.note === "Trực tin nhắn khách" && s.canDelete === true),
    JSON.stringify({ s1: s1.status, bad: bad.map((r) => r.status), n: list.data.shifts?.length }));
  const outsiderGet = await d.client.req(`/api/groups/${gid}/shifts`);
  const outsiderPost = await d.client.req(`/api/groups/${gid}/shifts`, { method: "POST", json: { date: day, start: "09:00", end: "10:00", userId: d.client.userId } });
  const outsiderDel = await d.client.req(`/api/groups/${gid}/shifts?shiftId=${s1.data.id}`, { method: "DELETE" });
  const anon = await new Client().req(`/api/groups/${gid}/shifts`);
  R.check("S2", "Người ngoài nhóm / chưa đăng nhập: không xem, không thêm, không xoá được lịch (404 / 401)", outsiderGet.status === 404 && outsiderPost.status === 404 && outsiderDel.status === 404 && anon.status === 401,
    [outsiderGet.status, outsiderPost.status, outsiderDel.status, anon.status]);
  const s2 = await a.client.req(`/api/groups/${gid}/shifts`, { method: "POST", json: { date: day, start: "18:00", end: "20:00", userId: a.client.userId } });
  const bDel = await b.client.req(`/api/groups/${gid}/shifts?shiftId=${s2.data.id}`, { method: "DELETE" });
  const cDel = await c.client.req(`/api/groups/${gid}/shifts?shiftId=${s1.data.id}`, { method: "DELETE" });
  R.check("S3", "Chỉ người tạo ca / người làm ca xoá được (người khác → 403)", bDel.status === 403 && cDel.status === 200, [bDel.status, cDel.status]);

  // ---------- Họp nhóm (API + quyền) ----------
  const dJoin = await d.client.req("/api/group-calls", { method: "POST", json: { c: gid, action: "join" } });
  const dState = await d.client.req(`/api/group-calls?c=${gid}`);
  R.check("M0", "Người ngoài nhóm không vào được cuộc họp, không xem được ai đang họp (404)", dJoin.status === 404 && dState.status === 404, [dJoin.status, dState.status]);

  // ---------- Lịch họp (API + thẻ trong nhóm + quyền) ----------
  const inHour = new Date(Date.now() + 3600_000).toISOString();
  const ev = await b.client.req(`/api/groups/${gid}/events`, { method: "POST", json: { title: "Họp doanh thu tuần", startsAt: inHour, durationMin: 60, repeatWeekly: true } });
  const evBad = await Promise.all([
    b.client.req(`/api/groups/${gid}/events`, { method: "POST", json: { title: "x", startsAt: inHour } }),
    b.client.req(`/api/groups/${gid}/events`, { method: "POST", json: { title: "Họp cũ", startsAt: new Date(Date.now() - 86400_000).toISOString() } }),
    b.client.req(`/api/groups/${gid}/events`, { method: "POST", json: { title: "Họp dài", startsAt: inHour, durationMin: 900 } }),
  ]);
  const cMsgs = await c.client.req(`/api/messages?conversationId=${gid}`);
  const card = JSON.stringify(cMsgs.data).includes("Họp doanh thu tuần") && JSON.stringify(cMsgs.data).includes('"EVENT"');
  const cEvents = await c.client.req(`/api/groups/${gid}/events`);
  R.check("E1", "Đặt lịch họp (lặp hằng tuần) → 201, cả nhóm thấy thẻ 📅 trong tin nhắn + trong danh sách lịch họp; tên quá ngắn / giờ đã qua / dài > 8 giờ → 400",
    ev.status === 201 && card && cEvents.data.events?.some((e) => e.id === ev.data.id && e.repeatWeekly && e.next) && evBad.every((r) => r.status === 400),
    JSON.stringify({ ev: ev.status, card, bad: evBad.map((r) => r.status) }));
  const dEv = await d.client.req(`/api/groups/${gid}/events`);
  const dPost = await d.client.req(`/api/groups/${gid}/events`, { method: "POST", json: { title: "Họp giả", startsAt: inHour } });
  const cCancel = await c.client.req(`/api/groups/${gid}/events?eventId=${ev.data.id}`, { method: "DELETE" });
  R.check("E2", "Người ngoài không xem / đặt được lịch họp (404); thành viên không phải người đặt không huỷ được (403)", dEv.status === 404 && dPost.status === 404 && cCancel.status === 403, [dEv.status, dPost.status, cCancel.status]);

  // ---------- Giao diện: 3 người, camera / micro giả ----------
  browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
  const open = async (u) => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, locale: "vi-VN", permissions: ["camera", "microphone"] });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${u.body.name}: ${e.message}`));
    await p.goto(BASE_URL + "/auth/login");
    await p.locator("#email").fill(u.body.email);
    await p.locator("#password").fill(u.body.password);
    await p.locator("#password").press("Enter");
    await p.waitForURL((x) => !x.pathname.startsWith("/auth"), { timeout: 30000 });
    await p.goto(`${BASE_URL}/vi/messages?c=${gid}`);
    await p.locator("[data-group-info-btn]").waitFor({ timeout: 20000 });
    return p;
  };
  const pa = await open(a);
  await sleep(1500);
  const pb = await open(b);
  await sleep(1500);

  // Thành viên + online
  await pa.locator("[data-group-info-btn]").click();
  await pa.locator("[data-group-info]").waitFor({ timeout: 10000 });
  const rows = await pa.locator("[data-group-member]").count();
  const bOnline = await pa.waitForFunction((id) => document.querySelector(`[data-group-member="${id}"]`)?.getAttribute("data-online") === "1", b.client.userId, { timeout: 15000 }).then(() => true).catch(() => false);
  const cOnline = await pa.locator(`[data-group-member="${c.client.userId}"]`).getAttribute("data-online");
  R.check("U1", "Bấm 'Thành viên & lịch' → thấy đủ 3 thành viên; Bình đang mở app → chấm 'Đang hoạt động'; Chi chưa mở → không", rows === 3 && bOnline && cOnline === "0", JSON.stringify({ rows, bOnline, cOnline }));

  await pa.keyboard.press("Escape");
  await sleep(400);

  // Đầu nhóm gọn: tên + dòng phụ sát nhau (trước đây luật nút 44px đẩy cách 44px, thanh cao 100px) + số người đang online
  const head = await pa.evaluate(() => {
    const h = document.querySelector("[data-group-title]")?.closest("h3");
    const sub = document.querySelector("[data-group-sub]");
    const bar = h?.closest(".pn-glass-bar");
    if (!h || !sub || !bar) return null;
    return { gap: Math.round(sub.getBoundingClientRect().top - h.getBoundingClientRect().bottom), bar: Math.round(bar.getBoundingClientRect().height), online: sub.querySelector("[data-group-online]")?.getAttribute("data-group-online") ?? null, faces: document.querySelectorAll("[data-group-faces] img").length };
  });
  R.check("H1", "Đầu nhóm gọn (tên ↔ dòng phụ ≤ 6px, thanh ≤ 72px), dòng phụ '… thành viên · 1 đang online', hàng mặt 2 thành viên khác", !!head && head.gap <= 6 && head.bar <= 72 && head.online === "1" && head.faces === 2, JSON.stringify(head));

  if (process.env.QA_SHOT) {
    await pa.screenshot({ path: `${process.env.QA_SHOT}/group_head.png` });
    await pb.screenshot({ path: `${process.env.QA_SHOT}/group_head_b.png` });
  }
  // Lịch 'Họp ngay' tạo SAU khi đo đầu nhóm (tới giờ họp thì dòng phụ đổi thành 'Tới giờ họp — Tham gia')
  const now5 = await a.client.req(`/api/groups/${gid}/events`, { method: "POST", json: { title: "Họp ngay", startsAt: new Date(Date.now() + 2 * 60_000).toISOString(), durationMin: 30 } });

  // Dán ảnh chụp màn hình (Ctrl+V) vào ô nhập → xem trước; Esc bỏ; dán lại + Enter → gửi tin ảnh
  const pasteShot = () => pb.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 320; c.height = 200;
    const g = c.getContext("2d");
    g.fillStyle = "#db2777"; g.fillRect(0, 0, 320, 200);
    g.fillStyle = "#fff"; g.font = "28px sans-serif"; g.fillText("QA screenshot", 40, 110);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "image.png", { type: "image/png" }));
    const ta = document.querySelector("[data-chat-input]");
    ta.focus();
    ta.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await pasteShot();
  const prev1 = await pb.locator("[data-paste-preview]").waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
  await pb.locator("[data-chat-input]").press("Escape");
  const pasteGone = await pb.locator("[data-paste-preview]").waitFor({ state: "detached", timeout: 3000 }).then(() => true).catch(() => false);
  await pasteShot();
  await pb.locator("[data-paste-preview]").waitFor({ timeout: 5000 });
  if (process.env.QA_SHOT) await pb.screenshot({ path: `${process.env.QA_SHOT}/paste_preview.png` });
  await pb.locator("[data-chat-input]").press("Enter");
  let imgSent = false;
  for (let i = 0; i < 20 && !imgSent; i++) {
    await sleep(1000);
    const m = await a.client.req(`/api/messages?conversationId=${gid}`);
    imgSent = (m.data.messages || []).some((x) => x.type === "IMAGE" && x.senderId === b.client.userId);
  }
  const shownA = await pa.locator("[data-msg-type='IMAGE'], .m-scroll img[src*='upload'], .m-scroll img[src*='blob'], .m-scroll img[src^='/']").first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  R.check("P1", "Ctrl+V ảnh chụp màn hình → hiện xem trước; Esc bỏ; dán lại + Enter → gửi tin ảnh, cả nhóm nhận", prev1 && pasteGone && imgSent, JSON.stringify({ prev1, pasteGone, imgSent, shownA }));

  // Lịch làm việc qua giao diện
  await pa.locator("[data-group-info-btn]").click();
  await pa.locator("[data-group-info]").waitFor({ timeout: 10000 });
  await pa.locator("[data-tab-schedule]").click();
  await pa.locator("[data-shift-add]").click();
  await pa.locator("[data-shift-user]").selectOption(b.client.userId);
  await pa.locator("[data-shift-start]").fill("10:00");
  await pa.locator("[data-shift-end]").fill("14:00");
  await pa.locator("[data-shift-note]").fill("Ca sáng QA");
  await pa.locator("[data-shift-save]").click();
  const shown = await pa.getByText("Ca sáng QA").first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  R.check("U2", "Thêm ca qua giao diện (Bình 10:00–14:00) → hiện ngay trong lịch tuần", shown, "");
  // Đặt lịch họp qua giao diện → thẻ trong nhóm + 'Họp sắp tới'
  await pa.locator("[data-meeting-add]").click();
  await pa.locator("[data-meeting-title]").fill("Họp sale QA");
  await pa.locator("[data-meeting-time]").fill("21:30");
  await pa.locator("[data-meeting-weekly]").check();
  await pa.locator("[data-meeting-save]").click();
  const upcomingUi = await pa.getByText("Họp sale QA").first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  await pa.keyboard.press("Escape");
  const cardUi = await pa.locator("[data-event-card]").filter({ hasText: "Họp sale QA" }).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
  R.check("U2b", "Đặt lịch họp qua giao diện (21:30, hằng tuần) → hiện ở 'Họp sắp tới' + thẻ 📅 trong nhóm", upcomingUi && cardUi, JSON.stringify({ upcomingUi, cardUi }));
  // Lịch 'Họp ngay' (2 phút nữa) → trong cửa sổ tham gia → đầu nhóm hiện 'Tới giờ họp — Tham gia'
  const sched = await pb.locator("[data-meeting-scheduled]").waitFor({ timeout: 70000 }).then(() => true).catch(() => false);
  R.check("U2c", "Lịch họp sắp tới giờ (≤ 10 phút) → đầu nhóm hiện 'Tới giờ họp: … — Tham gia'", now5.status === 201 && sched, JSON.stringify({ now5: now5.status, sched }));
  await pa.keyboard.press("Escape");

  // Họp: An bắt đầu → Bình thấy "Đang họp" → vào; Chi vào sau
  await pa.locator("[data-group-meet-btn]").click();
  await pa.locator('[data-gm-root="in"]').waitFor({ timeout: 20000 });
  const live = await pb.locator("[data-meeting-live]").waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
  R.check("U3", "An bắt đầu họp → Bình (đang ở nhóm) thấy 'Đang họp · 1 người — Tham gia' ngay", live, "");
  await (live ? pb.locator("[data-meeting-live]") : pb.locator("[data-group-meet-btn]")).click();
  await pb.locator('[data-gm-root="in"]').waitFor({ timeout: 20000 });
  const pc = await open(c);
  await pc.locator("[data-group-meet-btn]").click();
  await pc.locator('[data-gm-root="in"]').waitFor({ timeout: 20000 });
  // Mỗi người phải GIẢI MÃ được hình của 2 người còn lại
  const decoding = (p) => p.waitForFunction(() => [...document.querySelectorAll("[data-gm-tile] video")].filter((v) => !v.muted && v.videoWidth > 0 && v.readyState >= 2).length >= 2, null, { timeout: 30000 }).then(() => true).catch(() => false);
  const [va, vb, vc] = await Promise.all([decoding(pa), decoding(pb), decoding(pc)]);
  const counts = await Promise.all([pa, pb, pc].map((p) => p.locator("[data-gm-count]").innerText()));
  R.check("U4", "3 người cùng họp: ai cũng thấy hình 2 người còn lại (video giải mã thật), đếm 3 người", va && vb && vc && counts.every((x) => x.trim() === "3"), JSON.stringify({ va, vb, vc, counts }));

  // Tắt micro / camera
  await pb.locator("[data-gm-mic]").click();
  await pb.locator("[data-gm-cam]").click();
  const st = await pb.evaluate(() => ({ mic: document.querySelector("[data-gm-mic]")?.getAttribute("data-gm-mic"), cam: document.querySelector("[data-gm-cam]")?.getAttribute("data-gm-cam") }));
  R.check("U5", "Bình tắt micro + camera → nút chuyển trạng thái tắt", st.mic === "off" && st.cam === "off", JSON.stringify(st));

  // Rời họp
  await pc.locator("[data-gm-leave]").click();
  const gone = await pa.waitForFunction(() => document.querySelector("[data-gm-count]")?.textContent?.trim() === "2", null, { timeout: 15000 }).then(() => true).catch(() => false);
  const cClosed = (await pc.locator("[data-gm-root]").count()) === 0;
  R.check("U6", "Chi rời họp → màn họp của Chi đóng, An thấy còn 2 người", gone && cClosed, JSON.stringify({ gone, cClosed }));
  await pa.locator("[data-gm-leave]").click();
  await pb.locator("[data-gm-leave]").click();
  await sleep(1500);
  const empty = await a.client.req(`/api/group-calls?c=${gid}`);
  R.check("U7", "Mọi người rời → phòng họp trống", (empty.data.members || []).length === 0, JSON.stringify(empty.data));
  R.check("U8", "Không lỗi JS", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  R.check("FATAL", String(e?.message || e).slice(0, 300), false);
} finally {
  await browser?.close();
}
const sum = R.summary();
process.exit(sum.failed ? 1 : 0);
