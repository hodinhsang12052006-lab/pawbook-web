"use client";

// Thẻ "📅 Lịch họp" trong nhóm chat (Message type EVENT). Giờ hiện theo giờ máy người xem; lặp hằng tuần → lần kế tiếp.
// Nút "Tham gia họp" bật từ 10 phút trước giờ họp tới hết giờ (mở cuộc họp video của nhóm); "Thêm vào lịch" tải file .ics.
import React, { useEffect, useState } from "react";
import { CalendarPlus, CalendarDays, Repeat, Video } from "lucide-react";
import { currentLocale, tr } from "@/lib/i18n/tr";
import { useTr } from "@/lib/i18n/useTr";
import { isJoinable, nextOccurrence, parseEventBody } from "@/lib/groupEvents";

export const GROUP_MEET_EVENT = "pn-group-meet";

const pad = (n: number) => String(n).padStart(2, "0");
const icsDate = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;

function downloadIcs(title: string, start: Date, durationMin: number, weekly: boolean) {
  const end = new Date(start.getTime() + durationMin * 60_000);
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PawNail//Group meeting//VI", "BEGIN:VEVENT",
    `UID:${start.getTime()}-${Math.random().toString(36).slice(2)}@bitpawos.com`,
    `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
    ...(weekly ? ["RRULE:FREQ=WEEKLY"] : []),
    `SUMMARY:${title.replace(/[,;\\]/g, " ")}`, "DESCRIPTION:Họp nhóm trên PawNail — mở nhóm chat và bấm Tham gia họp",
    "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", "DESCRIPTION:Sắp tới giờ họp", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "lich-hop.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export default function EventCard({ body, conversationId, isSelf }: { body: string; conversationId: string | null | undefined; isSelf: boolean }) {
  useTr();
  const ev = parseEventBody(body);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!ev) return null;
  const next = nextOccurrence(ev, now);
  const shown = next ?? new Date(ev.startsAt);
  const end = new Date(shown.getTime() + ev.durationMin * 60_000);
  const loc = currentLocale() === "vi" ? "vi-VN" : "en-US";
  const day = shown.toLocaleDateString(loc, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const hm = (d: Date) => d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const live = !!next && isJoinable(next, ev.durationMin, now);
  const past = !next;
  const mins = next ? Math.round((next.getTime() - now) / 60_000) : 0;
  const soon = !live && !past ? (mins < 60 ? tr(`Còn ${mins} phút`, `In ${mins} min`) : mins < 1440 ? tr(`Còn ${Math.round(mins / 60)} giờ`, `In ${Math.round(mins / 60)}h`) : null) : null;
  return (
    <div data-event-card={ev.eid} className={`w-[280px] max-w-[85%] overflow-hidden rounded-[18px] ring-1 ${live ? "bg-emerald-500/10 ring-emerald-400/40" : "bg-[#221a28] ring-white/10"} ${isSelf ? "ml-auto" : ""}`}>
      <div className="flex items-center gap-2 border-b border-white/5 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide text-pink-200">
        <CalendarDays className="h-3.5 w-3.5" /> {tr("Lịch họp", "Meeting")}
        {ev.repeatWeekly && <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] normal-case tracking-normal text-slate-200"><Repeat className="h-3 w-3" /> {tr("Hằng tuần", "Weekly")}</span>}
      </div>
      <div className="space-y-1 px-3.5 py-3 text-left">
        <p className="text-[15px] font-bold leading-snug text-white">{ev.title}</p>
        <p className="text-[13px] capitalize text-slate-200">{day}</p>
        <p className="text-[13px] font-semibold tabular-nums text-slate-100">{hm(shown)} – {hm(end)} <span className="font-normal text-slate-400">· {ev.durationMin} {tr("phút", "min")}</span></p>
        {past ? <p className="text-xs text-slate-500">{tr("Cuộc họp đã kết thúc", "This meeting has ended")}</p> : soon ? <p className="text-xs font-semibold text-amber-200">{soon}</p> : null}
      </div>
      {!past && (
        <div className="grid grid-cols-2 border-t border-white/5">
          <button
            type="button"
            data-event-join
            disabled={!live}
            onClick={() => window.dispatchEvent(new CustomEvent(GROUP_MEET_EVENT, { detail: { conversationId } }))}
            className={`flex h-11 items-center justify-center gap-1.5 text-[13px] font-bold ${live ? "text-emerald-200 hover:bg-emerald-500/10" : "cursor-default text-slate-500"}`}
          >
            <Video className="h-4 w-4" /> {live ? tr("Tham gia họp", "Join now") : tr("Chưa tới giờ", "Not started")}
          </button>
          <button type="button" onClick={() => downloadIcs(ev.title, shown, ev.durationMin, ev.repeatWeekly)} className="flex h-11 items-center justify-center gap-1.5 border-l border-white/5 text-[13px] font-semibold text-pink-200 hover:bg-white/5">
            <CalendarPlus className="h-4 w-4" /> {tr("Thêm vào lịch", "Add to calendar")}
          </button>
        </div>
      )}
    </div>
  );
}
