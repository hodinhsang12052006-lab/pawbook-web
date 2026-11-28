"use client";

import { useEffect, useState } from "react";
import type { PresenceChannel } from "pusher-js";
import { acquireChannel, releaseChannel } from "./pusherClient";
import { tr } from "@/lib/i18n/tr";

// Trạng thái online THẬT qua Pusher presence channel "presence-user-<id>":
// - Người đang mở app tự vào kênh của chính mình (joinOwnPresence).
// - Ai muốn biết X có online không thì vào kênh của X và kiểm tra trong danh
//   sách thành viên có X hay không (server chỉ cho phép nếu 2 người từng nhắn
//   tin chung, xem app/api/pusher/auth).
// Nhiều component cùng xem 1 người (danh sách hội thoại + header chat) dùng
// chung 1 lượt subscribe nhờ đếm tham chiếu.

const presenceName = (userId: string) => `presence-user-${userId}`;

interface Entry {
  channel: PresenceChannel;
  refCount: number;
  listeners: Set<() => void>;
  notify: () => void;
}
const entries = new Map<string, Entry>();

function acquire(userId: string): Entry | null {
  if (!userId) return null;
  const name = presenceName(userId);
  const existing = entries.get(name);
  if (existing) {
    existing.refCount += 1;
    return existing;
  }
  // Qua bộ giữ kênh (lib/pusherResilience.ts): tự subscribe lại khi xin quyền thất bại / mạng chập chờn.
  const channel = acquireChannel(name) as PresenceChannel | null;
  if (!channel) return null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());
  const entry: Entry = { channel, refCount: 1, listeners, notify };
  channel.bind("pusher:subscription_succeeded", notify);
  channel.bind("pusher:member_added", notify);
  channel.bind("pusher:member_removed", notify);
  entries.set(name, entry);
  return entry;
}

function release(userId: string) {
  const name = presenceName(userId);
  const entry = entries.get(name);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    entries.delete(name);
    const notify = entry.notify;
    entry.channel.unbind("pusher:subscription_succeeded", notify);
    entry.channel.unbind("pusher:member_added", notify);
    entry.channel.unbind("pusher:member_removed", notify);
    releaseChannel(name);
  }
}

export function joinOwnPresence(userId: string): () => void {
  if (!acquire(userId)) return () => {};
  return () => release(userId);
}

export function useIsOnline(userId: string | null | undefined): boolean {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const entry = acquire(userId);
    if (!entry) return;
    const check = () => {
      try {
        setOnline(Boolean(entry.channel.members?.get(userId)));
      } catch {
        setOnline(false);
      }
    };
    entry.listeners.add(check);
    check();
    return () => {
      entry.listeners.delete(check);
      release(userId);
    };
  }, [userId]);

  return userId ? online : false;
}

/** Số người đang online trong 1 danh sách (đầu nhóm chat). Tối đa 24 người đầu — đủ cho nhóm làm việc, không mở quá nhiều kênh. */
export function useOnlineCount(userIds: string[]): number {
  const [count, setCount] = useState(0);
  const key = userIds.slice(0, 24).join(",");

  useEffect(() => {
    const ids = key ? key.split(",") : [];
    const held: { id: string; entry: Entry }[] = [];
    for (const id of ids) {
      const entry = acquire(id);
      if (entry) held.push({ id, entry });
    }
    const recount = () => {
      let n = 0;
      for (const { id, entry } of held) {
        try {
          if (entry.channel.members?.get(id)) n++;
        } catch {}
      }
      setCount(n);
    };
    held.forEach(({ entry }) => entry.listeners.add(recount));
    recount();
    return () => {
      held.forEach(({ id, entry }) => {
        entry.listeners.delete(recount);
        release(id);
      });
    };
  }, [key]);

  return key ? count : 0;
}

// "Hoạt động 5 phút trước" — chỉ hiện khi biết mốc hoạt động thật.
export function lastActiveLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return tr("Vừa hoạt động", "Active just now");
  if (mins < 60) return tr(`Hoạt động ${mins} phút trước`, `Active ${mins}m ago`);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return tr(`Hoạt động ${hours} giờ trước`, `Active ${hours}h ago`);
  const days = Math.floor(hours / 24);
  if (days < 7) return tr(`Hoạt động ${days} ngày trước`, `Active ${days}d ago`);
  return null;
}
