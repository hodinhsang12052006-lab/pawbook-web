"use client";

// Bảng thông tin NHÓM chat: thành viên (đang online / hoạt động lúc nào) · lịch & họp (GroupCalendar) · nút họp nhóm.
// Dùng cho nhóm nội bộ BitPaw và nhóm nhân viên của các tiệm trên PawNail.
import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, Users, Video, X } from "lucide-react";
import { PresenceAvatar, ROLE_VI } from "@/components/chat/chatShared";
import GroupCalendar from "./GroupCalendar";
import { avatarSrc } from "@/lib/avatar";
import { lastActiveLabel, useIsOnline } from "@/lib/presence";
import { tr } from "@/lib/i18n/tr";
import { useTr } from "@/lib/i18n/useTr";

export interface GroupMemberView { id: string; name: string | null; avatarUrl: string | null; role: string; lastActiveAt?: string | null }

function MemberRow({ m, me, staff }: { m: GroupMemberView; me: string; staff: boolean }) {
  const online = useIsOnline(m.id === me ? null : m.id);
  const status = m.id === me ? tr("Bạn", "You") : online ? tr("Đang hoạt động", "Active now") : lastActiveLabel(m.lastActiveAt) || tr("Chưa hoạt động gần đây", "Not active recently");
  return (
    <li data-group-member={m.id} data-online={online ? "1" : "0"} className="flex items-center gap-3 rounded-xl px-2 py-2">
      <PresenceAvatar userId={m.id} src={avatarSrc(m.avatarUrl, m.name, m.id)} alt={m.name || ""} size="h-10 w-10" watch={m.id !== me} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-white">{m.name || tr("Thành viên", "Member")}</span>
        <span className={`block truncate text-xs ${online ? "font-semibold text-emerald-300" : "text-slate-400"}`}>{status} · {m.role === "ADMIN" ? tr("Quản trị viên", "Admin") : staff ? tr("Nhân viên BitPaw", "BitPaw staff") : ROLE_VI()[m.role] || tr("Thành viên", "Member")}</span>
      </span>
    </li>
  );
}

export default function GroupInfoSheet({ convId, name, avatarUrl, members, me, meetingCount, onMeet, onClose }: {
  convId: string; name: string; avatarUrl?: string | null; members: GroupMemberView[]; me: string; meetingCount: number; onMeet: () => void; onClose: () => void;
}) {
  useTr();
  const [tab, setTab] = useState<"members" | "schedule">("members");
  // Ai là nhân viên BitPaw (nhãn "Nhân viên BitPaw" thay vì vai trò tài khoản)
  const [staff, setStaff] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    fetch(`/api/groups/${encodeURIComponent(convId)}/shifts?days=1`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && Array.isArray(d?.staff)) setStaff(new Set(d.staff)); })
      .catch(() => {});
    return () => { live = false; };
  }, [convId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Mình đầu tiên, rồi quản trị viên, rồi theo tên (số tự nhiên: Bitpaw 2 trước Bitpaw 10)
  const sorted = useMemo(() => [...members].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : (a.role === "ADMIN" ? 0 : 1) - (b.role === "ADMIN" ? 0 : 1) || (a.name || "").localeCompare(b.name || "", undefined, { numeric: true, sensitivity: "base" }))), [members, me]);
  return (
    <div className="fixed inset-0 z-[110] flex justify-end bg-black/60" onClick={onClose}>
      <aside role="dialog" aria-label={tr(`Thông tin nhóm ${name}`, `${name} group info`)} data-group-info onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col bg-[#15101a] shadow-2xl ring-1 ring-white/10">
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : <Users className="h-5 w-5 text-fuchsia-300" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold text-white">{name}</span>
            <span className="block text-xs text-slate-400">{tr(`${members.length} thành viên`, `${members.length} members`)}</span>
          </span>
          <button type="button" onClick={onClose} aria-label={tr("Đóng", "Close")} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
        </header>
        <div className="px-4 pt-3">
          <button type="button" onClick={onMeet} data-group-meet className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-pink-600 font-bold text-white hover:bg-pn-brand-hover">
            <Video className="h-5 w-5" /> {meetingCount > 0 ? tr(`Tham gia cuộc họp (${meetingCount} người)`, `Join meeting (${meetingCount})`) : tr("Bắt đầu họp nhóm", "Start a group meeting")}
          </button>
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "members"} onClick={() => setTab("members")} className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-bold ${tab === "members" ? "bg-white/10 text-white" : "text-slate-400"}`}><Users className="h-4 w-4" /> {tr("Thành viên", "Members")}</button>
            <button type="button" role="tab" aria-selected={tab === "schedule"} onClick={() => setTab("schedule")} data-tab-schedule className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-bold ${tab === "schedule" ? "bg-white/10 text-white" : "text-slate-400"}`}><CalendarDays className="h-4 w-4" /> {tr("Lịch & họp", "Calendar")}</button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {tab === "members" ? (
            <ul className="space-y-1">{sorted.map((m) => <MemberRow key={m.id} m={m} me={me} staff={staff.has(m.id)} />)}</ul>
          ) : (
            <GroupCalendar convId={convId} members={sorted} me={me} onMeet={onMeet} />
          )}
        </div>
      </aside>
    </div>
  );
}
