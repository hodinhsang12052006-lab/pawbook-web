import crypto from "node:crypto";
import { NextResponse, after } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import prisma from "@/lib/prisma";
import { groupForMember, isMissingTable } from "@/lib/groupAccess";
import { getPusherServer } from "@/lib/pusherServer";
import { chatChannelName } from "@/lib/pusherChannel";
import { sendPush } from "@/lib/push";
import { nextOccurrence } from "@/lib/groupEvents";

// LỊCH HỌP của 1 nhóm chat (chỉ thành viên):
//   GET    /api/groups/:id/events               → các lịch họp còn hiệu lực + lần họp kế tiếp
//   POST   /api/groups/:id/events { title, startsAt (ISO), durationMin, repeatWeekly }
//          → lưu + đăng thẻ "📅 Lịch họp" vào nhóm (Message type EVENT, realtime) + thông báo cho cả nhóm
//   DELETE /api/groups/:id/events?eventId=…     → người đặt lịch / ADMIN huỷ (đăng tin "Đã huỷ lịch họp")
type Ctx = { params: Promise<{ id: string }> };

async function me() {
  const s = await getServerSession(authOptions).catch(() => null);
  return (s?.user ?? null) as { id?: string; role?: string; name?: string | null } | null;
}

/** Đăng 1 tin vào nhóm (lưu + realtime) — giống /api/messages nhưng do máy chủ tạo. */
async function postToGroup(convId: string, memberIds: string[], senderId: string, senderName: string, type: string, body: string) {
  const id = "c" + crypto.randomBytes(12).toString("hex");
  const createdAt = new Date();
  await prisma.message.create({ data: { id, body, type, senderId, conversationId: convId, createdAt } });
  const payload = { id, content: body, senderId, receiverId: "", conversationId: convId, createdAt, type, sender: { id: senderId, name: senderName } };
  await getPusherServer()?.trigger([...new Set(memberIds)].map(chatChannelName), "new-message", { message: payload }).catch(() => {});
}

const fmtVn = (d: Date) => d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export async function GET(_req: Request, { params }: Ctx) {
  const u = await me();
  if (!u?.id) return NextResponse.json({ error: "Vui lòng đăng nhập.", errorEn: "Please log in." }, { status: 401 });
  const { id } = await params;
  const g = await groupForMember(id, u.id);
  if (!g) return NextResponse.json({ error: "Không tìm thấy nhóm.", errorEn: "Group not found." }, { status: 404 });
  try {
    const rows = await prisma.groupEvent.findMany({ where: { conversationId: id }, orderBy: { startsAt: "asc" }, take: 200 });
    const now = Date.now();
    const events = rows
      .map((e) => ({ id: e.id, title: e.title, startsAt: e.startsAt.toISOString(), durationMin: e.durationMin, repeatWeekly: e.repeatWeekly, createdById: e.createdById, canDelete: e.createdById === u.id || u.role === "ADMIN", next: nextOccurrence(e, now)?.toISOString() ?? null }))
      .filter((e) => e.next)
      .sort((a, b) => a.next!.localeCompare(b.next!));
    return NextResponse.json({ events }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (isMissingTable(e)) return NextResponse.json({ events: [], pending: true });
    console.error("GET events error:", e);
    return NextResponse.json({ error: "Không tải được lịch họp.", errorEn: "Couldn't load meetings." }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: Ctx) {
  const u = await me();
  if (!u?.id) return NextResponse.json({ error: "Vui lòng đăng nhập.", errorEn: "Please log in." }, { status: 401 });
  const { id } = await params;
  const g = await groupForMember(id, u.id);
  if (!g) return NextResponse.json({ error: "Không tìm thấy nhóm.", errorEn: "Group not found." }, { status: 404 });
  const b = (await req.json().catch(() => null)) as { title?: string; startsAt?: string; durationMin?: number; repeatWeekly?: boolean } | null;
  const title = String(b?.title || "").replace(/[<>]/g, "").trim().slice(0, 120);
  const startsAt = new Date(String(b?.startsAt || ""));
  const durationMin = Math.round(Number(b?.durationMin) || 60);
  if (title.length < 2) return NextResponse.json({ error: "Nhập tên cuộc họp.", errorEn: "Enter a meeting title." }, { status: 400 });
  if (!Number.isFinite(startsAt.getTime())) return NextResponse.json({ error: "Ngày giờ họp không hợp lệ.", errorEn: "Invalid meeting time." }, { status: 400 });
  if (startsAt.getTime() < Date.now() - 5 * 60_000 && !b?.repeatWeekly) return NextResponse.json({ error: "Giờ họp đã qua.", errorEn: "That time has already passed." }, { status: 400 });
  if (startsAt.getTime() > Date.now() + 366 * 86_400_000) return NextResponse.json({ error: "Chỉ đặt lịch trong vòng 1 năm.", errorEn: "Meetings can be scheduled up to a year ahead." }, { status: 400 });
  if (durationMin < 15 || durationMin > 480) return NextResponse.json({ error: "Thời lượng 15 phút – 8 giờ.", errorEn: "Duration must be 15 minutes to 8 hours." }, { status: 400 });
  try {
    if ((await prisma.groupEvent.count({ where: { conversationId: id } })) >= 100) return NextResponse.json({ error: "Nhóm đã có quá nhiều lịch họp.", errorEn: "This group has too many meetings." }, { status: 429 });
    const e = await prisma.groupEvent.create({ data: { conversationId: id, title, startsAt, durationMin, repeatWeekly: !!b?.repeatWeekly, createdById: u.id } });
    const memberIds = g.members.map((m) => m.id);
    const card = JSON.stringify({ eid: e.id, title, startsAt: startsAt.toISOString(), durationMin, repeatWeekly: e.repeatWeekly });
    await postToGroup(id, memberIds, u.id, u.name || "", "EVENT", card);
    try {
      after(() =>
        sendPush(memberIds.filter((m) => m !== u.id), {
          title: `📅 ${g.name || "Nhóm"}: lịch họp mới`,
          body: `${title} — ${fmtVn(startsAt)}${e.repeatWeekly ? " (hằng tuần)" : ""}`,
          url: `/messages?c=${id}`,
          tag: `pn-event-${e.id}`,
          en: { title: `📅 ${g.name || "Group"}: new meeting`, body: `${title} — ${startsAt.toUTCString().slice(0, 22)} UTC${e.repeatWeekly ? " (weekly)" : ""}` },
        }).then(() => undefined).catch(() => undefined),
      );
    } catch {}
    return NextResponse.json({ id: e.id, title, startsAt: startsAt.toISOString(), durationMin, repeatWeekly: e.repeatWeekly, canDelete: true, next: nextOccurrence(e)?.toISOString() ?? null }, { status: 201 });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ error: "Lịch họp đang được bật, thử lại sau ít phút.", errorEn: "Meetings are being switched on. Try again in a few minutes." }, { status: 503 });
    console.error("POST event error:", err);
    return NextResponse.json({ error: "Không đặt được lịch họp.", errorEn: "Couldn't schedule the meeting." }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const u = await me();
  if (!u?.id) return NextResponse.json({ error: "Vui lòng đăng nhập.", errorEn: "Please log in." }, { status: 401 });
  const { id } = await params;
  const g = await groupForMember(id, u.id);
  if (!g) return NextResponse.json({ error: "Không tìm thấy nhóm.", errorEn: "Group not found." }, { status: 404 });
  const eventId = new URL(req.url).searchParams.get("eventId") || "";
  try {
    const e = await prisma.groupEvent.findFirst({ where: { id: eventId, conversationId: id } });
    if (!e) return NextResponse.json({ error: "Không tìm thấy lịch họp.", errorEn: "Meeting not found." }, { status: 404 });
    if (e.createdById !== u.id && u.role !== "ADMIN") return NextResponse.json({ error: "Chỉ người đặt lịch mới huỷ được.", errorEn: "Only the organizer can cancel it." }, { status: 403 });
    await prisma.groupEvent.delete({ where: { id: e.id } });
    await postToGroup(id, g.members.map((m) => m.id), u.id, u.name || "", "SYSTEM", `❌ ${u.name || "Quản lý"} đã huỷ lịch họp "${e.title}"`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (isMissingTable(err)) return NextResponse.json({ error: "Lịch họp chưa bật.", errorEn: "Meetings aren't on yet." }, { status: 503 });
    console.error("DELETE event error:", err);
    return NextResponse.json({ error: "Không huỷ được lịch họp.", errorEn: "Couldn't cancel the meeting." }, { status: 500 });
  }
}
