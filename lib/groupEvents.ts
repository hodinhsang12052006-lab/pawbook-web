// LỊCH HỌP nhóm: dữ liệu thẻ "📅 Lịch họp" (Message type EVENT, body = JSON) + tính các lần họp (lặp hằng tuần).
// Thuần — dùng được ở máy chủ lẫn trình duyệt.

export interface EventCard { eid: string; title: string; startsAt: string; durationMin: number; repeatWeekly: boolean }

export function parseEventBody(body: string | null | undefined): EventCard | null {
  try {
    const o = JSON.parse(body || "");
    if (!o || typeof o.title !== "string" || typeof o.startsAt !== "string") return null;
    return { eid: String(o.eid || ""), title: o.title.slice(0, 120), startsAt: o.startsAt, durationMin: Math.max(15, Math.min(480, Number(o.durationMin) || 60)), repeatWeekly: !!o.repeatWeekly };
  } catch {
    return null;
  }
}

const WEEK = 7 * 86_400_000;
/** Lần họp kế tiếp còn chưa KẾT THÚC (lặp hằng tuần → nhảy theo tuần), hoặc null nếu đã qua (không lặp). */
export function nextOccurrence(e: { startsAt: string | Date; durationMin: number; repeatWeekly: boolean }, now = Date.now()): Date | null {
  let t = new Date(e.startsAt).getTime();
  const dur = e.durationMin * 60_000;
  if (t + dur > now) return new Date(t);
  if (!e.repeatWeekly) return null;
  const n = Math.ceil((now - dur - t) / WEEK);
  t += n * WEEK;
  if (t + dur <= now) t += WEEK;
  return new Date(t);
}

/** Đang trong "cửa sổ tham gia": 10 phút trước giờ họp tới hết giờ họp. */
export const isJoinable = (start: Date, durationMin: number, now = Date.now()) => now >= start.getTime() - 10 * 60_000 && now <= start.getTime() + durationMin * 60_000;
