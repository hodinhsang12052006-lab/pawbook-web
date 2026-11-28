// Nhắc lịch họp nhóm mỗi sáng (cron /api/cron/content, 01:00 UTC = 8:00 sáng giờ Việt Nam): cuộc họp nào diễn ra trong
// 24 giờ tới → thông báo đẩy cho cả nhóm "Hôm nay họp lúc …". Không nhắc 2 lần cùng 1 lần họp (AppSetting).
import prisma from "@/lib/prisma";
import { sendPush } from "@/lib/push";
import { nextOccurrence } from "@/lib/groupEvents";
import { getSetting, setSetting } from "@/lib/settings";
import { isMissingTable } from "@/lib/groupAccess";

const KEY = "group_event_reminded";

export async function remindGroupMeetings(now = new Date()): Promise<{ reminded: number; reason?: string }> {
  let rows;
  try {
    rows = await prisma.groupEvent.findMany({ take: 500 });
  } catch (e) {
    if (isMissingTable(e)) return { reminded: 0, reason: "chưa có bảng GroupEvent" };
    throw e;
  }
  let done: string[] = [];
  try { done = JSON.parse((await getSetting(KEY)) || "[]"); } catch {}
  const seen = new Set(done);
  let reminded = 0;
  for (const e of rows) {
    const next = nextOccurrence(e, now.getTime());
    if (!next || next.getTime() - now.getTime() > 24 * 3_600_000) continue;
    const tag = `${e.id}@${next.toISOString()}`;
    if (seen.has(tag)) continue;
    const conv = await prisma.conversation.findUnique({ where: { id: e.conversationId }, select: { name: true, participants: { select: { id: true } } } });
    if (!conv) continue;
    const vn = next.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
    const vnDay = next.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "long", day: "2-digit", month: "2-digit" });
    await sendPush(conv.participants.map((p) => p.id), {
      title: `⏰ ${conv.name || "Nhóm"}: họp lúc ${vn}`,
      body: `${e.title} — ${vnDay}. Tới giờ mở nhóm và bấm “Tham gia họp”.`,
      url: `/messages?c=${e.conversationId}`,
      tag: `pn-event-remind-${e.id}`,
      en: { title: `⏰ ${conv.name || "Group"}: meeting today`, body: `${e.title} at ${next.toUTCString().slice(17, 22)} UTC. Open the group and tap “Join now”.` },
    }).catch(() => 0);
    seen.add(tag);
    reminded++;
  }
  if (reminded) await setSetting(KEY, JSON.stringify([...seen].slice(-1000))).catch(() => {});
  return { reminded };
}
