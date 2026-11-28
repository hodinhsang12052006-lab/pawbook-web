"use client";

// LỊCH của nhóm: "Họp sắp tới" + dải 7 ngày (chấm xanh = họp, chấm hồng = ca làm) + chi tiết ngày đang chọn + đặt lịch
// họp (tự đăng thẻ 📅 vào nhóm, báo cả nhóm) / thêm ca làm. Giờ họp nhập theo giờ máy người đặt, lưu UTC.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Plus, Repeat, Trash2, Video } from "lucide-react";
import { currentLocale, tr } from "@/lib/i18n/tr";
import { apiError } from "@/lib/i18n/apiError";
import { isJoinable } from "@/lib/groupEvents";

export interface CalMember { id: string; name: string | null }
interface Shift { id: string; userId: string; date: string; start: string; end: string; note: string; canDelete: boolean }
interface MeetingEvent { id: string; title: string; startsAt: string; durationMin: number; repeatWeekly: boolean; canDelete: boolean; next: string | null }

const WEEK_MS = 7 * 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const mondayOf = (d: Date) => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/** Các lần họp rơi vào [from, to) — lặp hằng tuần thì nhân theo tuần. */
function occurrencesIn(e: MeetingEvent, from: Date, to: Date): Date[] {
  const t0 = new Date(e.startsAt).getTime();
  if (!e.repeatWeekly) return t0 >= from.getTime() && t0 < to.getTime() ? [new Date(t0)] : [];
  const out: Date[] = [];
  for (let t = t0 + Math.max(0, Math.ceil((from.getTime() - t0) / WEEK_MS)) * WEEK_MS; t < to.getTime(); t += WEEK_MS) if (t >= t0) out.push(new Date(t));
  return out;
}

export default function GroupCalendar({ convId, members, me, onMeet }: { convId: string; members: CalMember[]; me: string; onMeet: () => void }) {
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [sel, setSel] = useState(() => iso(new Date()));
  const [shifts, setShifts] = useState<{ key: string; list: Shift[]; pending?: boolean } | null>(null);
  const [events, setEvents] = useState<MeetingEvent[] | null>(null);
  const [form, setForm] = useState<null | "meeting" | "shift">(null);
  const [busy, setBusy] = useState(false);
  const key = iso(week);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  const loc = currentLocale() === "vi" ? "vi-VN" : "en-US";
  const today = iso(new Date());
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name || tr("Thành viên", "Member");
  const hm = (d: Date) => d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const fmtDay = (d: Date) => d.toLocaleDateString(loc, { weekday: "short", day: "2-digit", month: "2-digit" });

  const loadShifts = useCallback(() => {
    fetch(`/api/groups/${encodeURIComponent(convId)}/shifts?from=${key}&days=7`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null)).catch(() => null)
      .then((r) => setShifts({ key, list: r?.shifts || [], pending: r?.pending }));
  }, [convId, key]);
  const loadEvents = useCallback(() => {
    fetch(`/api/groups/${encodeURIComponent(convId)}/events`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null)).catch(() => null)
      .then((r) => setEvents(r?.events || []));
  }, [convId]);
  useEffect(() => { loadShifts(); }, [loadShifts]);
  useEffect(() => { loadEvents(); }, [loadEvents]);

  const weekEnd = addDays(week, 7);
  const occ = (events || []).flatMap((e) => occurrencesIn(e, week, weekEnd).map((d) => ({ e, d })));
  const dayOcc = (ds: string) => occ.filter((o) => iso(o.d) === ds).sort((a, b) => a.d.getTime() - b.d.getTime());
  const dayShifts = (ds: string) => (shifts?.key === key ? shifts.list : []).filter((x) => x.date === ds);
  const upcoming = (events || []).filter((e) => e.next).slice(0, 3);
  const nextDays = Array.from({ length: 21 }, (_, i) => addDays(new Date(), i));

  const [mf, setMf] = useState({ title: tr("Họp nội bộ", "Team meeting"), date: iso(new Date()), time: "20:00", duration: 60, weekly: false });
  const [sf, setSf] = useState({ date: iso(new Date()), start: "09:00", end: "17:00", userId: me, note: "" });

  const saveMeeting = async () => {
    const startsAt = new Date(`${mf.date}T${mf.time}:00`); // giờ máy người đặt lịch
    setBusy(true);
    const r = await fetch(`/api/groups/${encodeURIComponent(convId)}/events`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: mf.title, startsAt: startsAt.toISOString(), durationMin: mf.duration, repeatWeekly: mf.weekly }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return toast.error(apiError(d, "Không đặt được lịch họp.", "Couldn't schedule the meeting."));
    toast.success(tr("Đã đặt lịch họp — cả nhóm đã nhận thông báo", "Meeting scheduled — the whole group was notified"));
    setForm(null);
    setSel(mf.date);
    setWeek(mondayOf(new Date(`${mf.date}T00:00:00`)));
    loadEvents();
  };
  const saveShift = async () => {
    setBusy(true);
    const r = await fetch(`/api/groups/${encodeURIComponent(convId)}/shifts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sf) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return toast.error(apiError(d, "Không thêm được ca.", "Couldn't add the shift."));
    toast.success(tr("Đã thêm ca làm", "Shift added"));
    setForm(null);
    setSel(sf.date);
    setWeek(mondayOf(new Date(`${sf.date}T00:00:00`)));
    loadShifts();
  };
  const delShift = async (x: Shift) => {
    const r = await fetch(`/api/groups/${encodeURIComponent(convId)}/shifts?shiftId=${encodeURIComponent(x.id)}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) return toast.error(tr("Không xoá được ca.", "Couldn't delete the shift."));
    loadShifts();
  };
  const delEvent = async (e: MeetingEvent) => {
    if (!confirm(tr(`Huỷ lịch họp "${e.title}"? Cả nhóm sẽ nhận tin huỷ.`, `Cancel "${e.title}"? The group will be told.`))) return;
    const r = await fetch(`/api/groups/${encodeURIComponent(convId)}/events?eventId=${encodeURIComponent(e.id)}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) return toast.error(tr("Không huỷ được lịch họp.", "Couldn't cancel the meeting."));
    loadEvents();
  };
  const selDate = new Date(`${sel}T00:00:00`);
  const so = dayOcc(sel);
  const ss = dayShifts(sel);

  return (
    <div className="space-y-4" data-group-schedule>
      <section>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">{tr("Họp sắp tới", "Upcoming meetings")}</h3>
        {events === null ? (
          <div className="flex justify-center py-3"><Loader2 className="h-4 w-4 animate-spin text-pink-400" /></div>
        ) : upcoming.length === 0 ? (
          <p className="rounded-xl bg-white/[0.03] px-3 py-2.5 text-sm text-slate-400 ring-1 ring-white/10">{tr("Chưa có lịch họp. Bấm “Đặt lịch họp” để báo cả nhóm.", "No meetings yet. Tap “Schedule meeting” to notify the group.")}</p>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((e) => {
              const n = new Date(e.next!);
              const live = isJoinable(n, e.durationMin);
              return (
                <li key={e.id} data-upcoming={e.id} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ${live ? "bg-emerald-500/10 ring-emerald-400/40" : "bg-white/[0.04] ring-white/10"}`}>
                  <span className="flex w-12 flex-shrink-0 flex-col items-center rounded-lg bg-white/[0.06] py-1">
                    <span className="text-[10px] font-bold uppercase text-pink-200">{n.toLocaleDateString(loc, { weekday: "short" })}</span>
                    <span className="text-lg font-black leading-none text-white">{n.getDate()}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-white">{e.title}</span>
                    <span className="flex items-center gap-1 text-xs text-slate-400">{hm(n)} · {e.durationMin} {tr("phút", "min")}{e.repeatWeekly && <> · <Repeat className="h-3 w-3" /> {tr("hằng tuần", "weekly")}</>}</span>
                  </span>
                  {live ? (
                    <button type="button" onClick={onMeet} className="h-9 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-white">{tr("Tham gia", "Join")}</button>
                  ) : e.canDelete ? (
                    <button type="button" onClick={() => delEvent(e)} aria-label={tr("Huỷ lịch họp", "Cancel meeting")} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" onClick={() => setWeek((w) => addDays(w, -7))} aria-label={tr("Tuần trước", "Previous week")} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
          <p className="text-sm font-bold capitalize text-white">{days[0].toLocaleDateString(loc, { month: "long", year: "numeric" })}</p>
          <button type="button" onClick={() => setWeek((w) => addDays(w, 7))} aria-label={tr("Tuần sau", "Next week")} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1" role="tablist" aria-label={tr("Chọn ngày", "Pick a day")}>
          {days.map((d) => {
            const ds = iso(d);
            const hasM = dayOcc(ds).length > 0;
            const hasS = dayShifts(ds).length > 0;
            const on = ds === sel;
            return (
              <button key={ds} type="button" role="tab" aria-selected={on} data-day={ds} onClick={() => setSel(ds)}
                className={`flex flex-col items-center rounded-xl py-2 transition-colors ${on ? "bg-pink-600 text-white" : ds === today ? "bg-white/[0.08] text-white ring-1 ring-pink-400/50" : "text-slate-300 hover:bg-white/[0.05]"}`}>
                <span className="text-[10px] font-semibold uppercase opacity-80">{d.toLocaleDateString(loc, { weekday: "short" }).replace(/\.$/, "")}</span>
                <span className="text-base font-black leading-tight">{d.getDate()}</span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {hasM && <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-white" : "bg-emerald-400"}`} />}
                  {hasS && <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-white/70" : "bg-pink-400"}`} />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/10" data-day-detail={sel}>
          <p className="mb-2 text-sm font-bold capitalize text-white">{selDate.toLocaleDateString(loc, { weekday: "long", day: "2-digit", month: "2-digit" })}</p>
          {shifts?.pending && <p className="mb-2 text-xs text-amber-200">{tr("Lịch làm việc đang được bật, thử lại sau ít phút.", "The schedule is being switched on.")}</p>}
          {so.length === 0 && ss.length === 0 ? (
            <p className="text-sm text-slate-500">{tr("Không có lịch trong ngày này.", "Nothing scheduled this day.")}</p>
          ) : (
            <ul className="space-y-1.5">
              {so.map(({ e, d }) => (
                <li key={`m-${e.id}-${d.getTime()}`} data-day-meeting={e.id} className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-2.5 py-2 text-sm ring-1 ring-emerald-400/25">
                  <Video className="h-4 w-4 flex-shrink-0 text-emerald-300" />
                  <span className="w-[96px] flex-shrink-0 font-semibold tabular-nums text-white">{hm(d)}–{hm(new Date(d.getTime() + e.durationMin * 60_000))}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-100">{e.title}</span>
                </li>
              ))}
              {ss.map((x) => (
                <li key={x.id} data-shift={x.id} className="flex items-center gap-2 rounded-lg bg-pink-500/[0.08] px-2.5 py-2 text-sm ring-1 ring-pink-400/20">
                  <CalendarDays className="h-4 w-4 flex-shrink-0 text-pink-300" />
                  <span className="w-[96px] flex-shrink-0 font-semibold tabular-nums text-white">{x.start}–{x.end}</span>
                  <span className={`min-w-0 flex-1 truncate ${x.userId === me ? "font-semibold text-pink-100" : "text-slate-200"}`}>{nameOf(x.userId)}{x.note ? <span className="text-slate-400"> · {x.note}</span> : null}</span>
                  {x.canDelete && <button type="button" onClick={() => delShift(x)} aria-label={tr("Xoá ca", "Delete shift")} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {form === "meeting" ? (
        <div className="space-y-2 rounded-xl bg-white/[0.04] p-3 ring-1 ring-emerald-400/25" data-meeting-form>
          <p className="text-sm font-bold text-white">{tr("Đặt lịch họp", "Schedule a meeting")}</p>
          <label className="block text-xs text-slate-400">{tr("Tên cuộc họp", "Title")}<input value={mf.title} maxLength={120} onChange={(e) => setMf({ ...mf, title: e.target.value })} className="input-field mt-1" data-meeting-title /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-400">{tr("Ngày", "Date")}
              <select value={mf.date} onChange={(e) => setMf({ ...mf, date: e.target.value })} className="input-field mt-1" data-meeting-date>
                {nextDays.map((d) => <option key={iso(d)} value={iso(d)}>{fmtDay(d)}</option>)}
              </select>
            </label>
            <label className="text-xs text-slate-400">{tr("Giờ", "Time")}<input type="time" value={mf.time} onChange={(e) => setMf({ ...mf, time: e.target.value })} className="input-field mt-1" data-meeting-time /></label>
            <label className="text-xs text-slate-400">{tr("Thời lượng", "Duration")}
              <select value={mf.duration} onChange={(e) => setMf({ ...mf, duration: Number(e.target.value) })} className="input-field mt-1">
                {[30, 45, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{m < 60 ? `${m} ${tr("phút", "min")}` : `${m / 60} ${tr("giờ", "h")}`}</option>)}
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-sm text-slate-200"><input type="checkbox" checked={mf.weekly} onChange={(e) => setMf({ ...mf, weekly: e.target.checked })} className="h-4 w-4 accent-pink-500" data-meeting-weekly /> {tr("Lặp hằng tuần", "Repeat weekly")}</label>
          </div>
          <p className="text-[11px] text-slate-500">{tr("Cả nhóm nhận thẻ lịch họp trong tin nhắn + thông báo. Tới giờ, bấm “Tham gia họp”.", "Everyone gets a meeting card in the chat plus a notification. When it's time, tap “Join now”.")}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm(null)} className="h-10 flex-1 rounded-xl text-sm font-bold text-slate-300 ring-1 ring-white/10">{tr("Huỷ", "Cancel")}</button>
            <button type="button" disabled={busy} onClick={saveMeeting} data-meeting-save className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Đặt lịch", "Schedule")}</button>
          </div>
        </div>
      ) : form === "shift" ? (
        <div className="space-y-2 rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/10" data-shift-form>
          <p className="text-sm font-bold text-white">{tr("Thêm ca làm", "Add a shift")}</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2 text-xs text-slate-400">{tr("Ngày", "Date")}
              <select value={sf.date} onChange={(e) => setSf({ ...sf, date: e.target.value })} className="input-field mt-1" data-shift-date>
                {nextDays.map((d) => <option key={iso(d)} value={iso(d)}>{fmtDay(d)}</option>)}
              </select>
            </label>
            <label className="text-xs text-slate-400">{tr("Bắt đầu", "Start")}<input type="time" value={sf.start} onChange={(e) => setSf({ ...sf, start: e.target.value })} className="input-field mt-1" data-shift-start /></label>
            <label className="text-xs text-slate-400">{tr("Kết thúc", "End")}<input type="time" value={sf.end} onChange={(e) => setSf({ ...sf, end: e.target.value })} className="input-field mt-1" data-shift-end /></label>
            <label className="col-span-2 text-xs text-slate-400">{tr("Người làm", "Who")}
              <select value={sf.userId} onChange={(e) => setSf({ ...sf, userId: e.target.value })} className="input-field mt-1" data-shift-user>
                {members.map((m) => <option key={m.id} value={m.id}>{m.id === me ? `${m.name || ""} (${tr("bạn", "you")})` : m.name}</option>)}
              </select>
            </label>
            <label className="col-span-2 text-xs text-slate-400">{tr("Ghi chú", "Note")}<input value={sf.note} maxLength={200} onChange={(e) => setSf({ ...sf, note: e.target.value })} placeholder={tr("VD: trực tin nhắn khách, chốt doanh thu…", "e.g. customer chat duty, revenue close…")} className="input-field mt-1" data-shift-note /></label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm(null)} className="h-10 flex-1 rounded-xl text-sm font-bold text-slate-300 ring-1 ring-white/10">{tr("Huỷ", "Cancel")}</button>
            <button type="button" disabled={busy} onClick={saveShift} data-shift-save className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-pink-600 text-sm font-bold text-white disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr("Lưu ca", "Save shift")}</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setMf((f) => ({ ...f, date: sel >= today ? sel : today })); setForm("meeting"); }} data-meeting-add className="flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold text-emerald-200 ring-1 ring-emerald-400/30 hover:bg-emerald-500/10"><Video className="h-4 w-4" /> {tr("Đặt lịch họp", "Schedule meeting")}</button>
          <button type="button" onClick={() => { setSf((f) => ({ ...f, date: sel >= today ? sel : today })); setForm("shift"); }} data-shift-add className="flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold text-pink-200 ring-1 ring-pink-500/30 hover:bg-pink-500/10"><Plus className="h-4 w-4" /> {tr("Thêm ca làm", "Add shift")}</button>
        </div>
      )}
    </div>
  );
}
