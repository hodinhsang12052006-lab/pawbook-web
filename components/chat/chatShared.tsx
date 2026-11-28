"use client";

// Hằng số, kiểu dữ liệu và component nhỏ dùng chung cho trang Tin nhắn —
// tách khỏi MessagesContent.tsx (file chính quá dài).
import React from "react";
import { useIsOnline } from "@/lib/presence";
import { tr } from "@/lib/i18n/tr";
import { listTime } from "@/lib/chat/chatTime";

export const POPULAR_EMOJIS = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇",
  "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚",
  "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "🤓", "😎", "🤩",
  "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣",
  "😖", "😫", "😩", "🥺", "😢", "😭", "😤", "😠", "😡", "🤬",
  "🤯", "😳", "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗",
  "🤔", "🤭", "🤫", "🤥", "😶", "😐", "😑", "😬", "🙄", "😯",
  "✍️", "👍", "👎", "👊", "✊", "🤛", "🤜", "🤝", "👏", "🙌",
  "👐", "🤲", "🙏", "💅", "🤳", "💪", "🦾", "🦿", "❤️", "🧡",
  "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "🔥", "✨",
];

export interface UserType {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  isInternal?: boolean;
  lastActiveAt?: string | null;
}

export interface MessageType {
  id: string;
  content: string;
  type: string;
  senderId: string;
  receiverId: string;
  createdAt: string;
  sender?: { id: string; name: string; avatarUrl: string | null; role: string };
  receiver?: { id: string; name: string; avatarUrl: string | null; role: string };
  conversationId: string;
  isOptimistic?: boolean;
  sendError?: boolean;
  reactions?: { e: string; u: string }[];
  /** Mã do máy gửi tạo (V2): khoá React ổn định từ lúc hiện bong bóng tạm tới khi máy chủ xác nhận. */
  clientId?: string;
}

// Bỏ dấu tiếng Việt để tìm "nguyen" ra "Nguyễn".
export { foldVi } from "@/lib/chat/fold";

// Giờ ở danh sách chat (V2: lib/chat/chatTime — đúng ngôn ngữ + thị trường, "3:13 PM" / "15:13" / "Mon" / "Oct 30").
export function shortChatTime(iso: string, market?: string | null) {
  return listTime(iso, market);
}

// Avatar có chấm xanh khi người đó THẬT SỰ đang mở app (Pusher presence).
// watch=false: không theo dõi online (VD: người chưa từng nhắn chung — server sẽ từ chối).
export function PresenceAvatar({ userId, src, alt, size = "h-11 w-11", watch = true }: { userId: string; src: string; alt: string; size?: string; watch?: boolean }) {
  const online = useIsOnline(watch ? userId : null);
  return (
    <span className={`relative ${size} flex-shrink-0`}>
      <img src={src} alt={alt} loading="lazy" className={`${size} rounded-full object-cover ring-1 ring-white/10`} />
      {online && (
        <span aria-label={tr("Đang hoạt động", "Active now")} className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-slate-950 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
      )}
    </span>
  );
}

// 3 chấm nhảy "đang soạn tin".
export function TypingDots({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} aria-hidden>
      <span className="typing-dot" />
      <span className="typing-dot" style={{ animationDelay: "0.15s" }} />
      <span className="typing-dot" style={{ animationDelay: "0.3s" }} />
    </span>
  );
}

// "missed:audio" | "declined:video" | "ended:audio:125" → mô tả hiển thị.
export function describeCall(body: string) {
  const [outcome, kind, secs] = body.split(":");
  const label = kind === "video" ? tr("Cuộc gọi video", "Video call") : tr("Cuộc gọi thoại", "Voice call");
  if (outcome === "ended") {
    const n = Number(secs) || 0;
    return { missed: false, kind: kind === "video" ? "video" : "audio", text: `${label} · ${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` };
  }
  return { missed: true, kind: kind === "video" ? "video" : "audio", text: outcome === "declined" ? tr(`${label} bị từ chối`, `${label} declined`) : tr(`${label} nhỡ`, `Missed ${label.toLowerCase()}`) };
}

// Hàm (không phải hằng) để nhãn đổi theo VI/EN.
export const ROLE_VI = (): Record<string, string> => ({ OWNER: tr("Chủ tiệm", "Salon owner"), TECHNICIAN: tr("Thợ nail", "Nail tech"), ADMIN: tr("Quản trị viên", "Admin"), CLIENT: tr("Khách làm nail", "Nail client") });

export interface ConversationType {
  id: string;
  isGroup: boolean;
  name: string | null;
  createdAt: string;
  participants: UserType[];
  messages: { id: string; body: string; type: string; senderId: string; conversationId: string; createdAt: string }[];
  unreadCount?: number;
  partnerLastReadAt?: string | null;
  /** Ảnh nhóm (VD logo công ty cho nhóm nhân viên) — lib/conversationReads GROUP_AVATARS_KEY */
  groupAvatarUrl?: string | null;
  /** Tên hiển thị trong nhóm { userId: tên } (lib/groupNicknames) */
  groupNicknames?: Record<string, string> | null;
}

export interface ActiveChatType {
  id: string;
  name: string;
  avatarUrl: string;
  role: string;
  isGroup: boolean;
  isOnline: boolean;
  statusText: string;
  conversationId?: string;
}

export interface MessagesContentProps {
  initialSessionUser: any;
  initialConversations: any[];
  initialMessages: any[];
  initialSystemUsers: any[];
  /** Bong bóng chat Android (lib/bubbleMode.ts): chỉ khung chat của cuộc trò chuyện ?c= — không danh sách / nút quay lại / gọi. */
  bubble?: boolean;
}

// ---------------------------------------------------------------------------
// Local message cache: Record<chatKey, ChatBucket>. A chat is keyed by its
// real conversationId once known; a brand-new 1-1 chat that hasn't sent or
// received a first message yet has no conversationId, so it's keyed by
// `partner:<userId>` until the server resolves a real one (see rekeyBucket).
//
// This is the whole point of the zero-latency requirement: once a chat's key
// has an entry here, switching back to it renders its messages on the same
// frame — no fetch, no spinner, nothing. A background refresh still runs to
// pick up anything new, but it only ever merges into the bucket, never clears
// it, so the screen never goes blank.
// ---------------------------------------------------------------------------
export interface ChatBucket {
  messages: MessageType[];
  nextCursor: string | null;
  // Bản lấy từ bộ nhớ máy (chưa đồng bộ mạng) — chỉ để hiện ngay khi mở chat.
  fromDisk?: boolean;
}

export function chatKeyFor(chat: { id: string; conversationId?: string } | null | undefined): string | null {
  if (!chat) return null;
  return chat.conversationId || `partner:${chat.id}`;
}

// Gộp + sắp xếp. Tin xác nhận từ máy chủ (phản hồi POST hoặc Pusher, tới theo thứ tự nào cũng được) THAY bong
// bóng tạm cùng clientId ngay tại chỗ — giữ clientId làm khoá React → không dựng lại, không chạy lại hiệu ứng.
// (Trước đây khớp theo NỘI DUNG: gửi "ok" 2 lần liền thì 1 phản hồi xoá cả 2 bong bóng tạm.)
// Tin đang chờ gửi xếp sau mọi tin đã xác nhận.
export function mergeSorted(a: MessageType[], b: MessageType[]): MessageType[] {
  const map = new Map<string, MessageType>();
  const byClient = new Map<string, string>();
  const put = (m: MessageType) => {
    if (m.clientId) {
      const prevId = byClient.get(m.clientId);
      if (prevId && prevId !== m.id) {
        const prev = map.get(prevId);
        map.delete(prevId);
        // tin tạm bị thay bởi bản thật; bản thật tới trước rồi thì giữ bản thật
        if (prev && !prev.isOptimistic && m.isOptimistic) { map.set(prevId, prev); return; }
      }
      byClient.set(m.clientId, m.id);
    }
    const old = map.get(m.id);
    map.set(m.id, old?.clientId && !m.clientId ? { ...m, clientId: old.clientId } : m);
  };
  a.forEach(put);
  b.forEach(put);
  return Array.from(map.values()).sort(
    (x, y) => (x.isOptimistic ? 1 : 0) - (y.isOptimistic ? 1 : 0) || new Date(x.createdAt).getTime() - new Date(y.createdAt).getTime()
  );
}

/** Ghép 1 trang tin MỚI từ máy chủ vào bản đang có (bản lưu trên máy / bản cũ): tin đã gửi xong nằm trong khoảng thời gian
 *  trang này phủ mà máy chủ không trả về = đã bị xoá → bỏ (trước đây tin đã xoá trên máy chủ cứ hiện mãi từ bản lưu trên
 *  máy). `hasOlder` false = trang này là toàn bộ lịch sử → bỏ mọi tin cũ không còn trên máy chủ. Tin đang gửi / gửi lỗi
 *  (chưa có trên máy chủ) và tin MỚI hơn trang này (vừa tới qua realtime) luôn giữ. */
export function mergeFresh(current: MessageType[], fresh: MessageType[], hasOlder: boolean): MessageType[] {
  const keep = (m: MessageType) => m.isOptimistic || m.sendError || String(m.id).startsWith("temp");
  const ids = new Set(fresh.map((m) => m.id));
  const times = fresh.map((m) => new Date(m.createdAt).getTime()).filter((t) => Number.isFinite(t));
  const newest = times.length ? Math.max(...times) : -Infinity;
  const oldest = hasOlder ? (times.length ? Math.min(...times) : Infinity) : -Infinity;
  const kept = current.filter((m) => {
    if (keep(m) || ids.has(m.id)) return true;
    const t = new Date(m.createdAt).getTime();
    return !(t >= oldest && t <= newest) && !(!hasOlder && !times.length);
  });
  return mergeSorted(kept, fresh);
}

export function mapServerMessage(m: any): MessageType {
  return {
    id: m.id,
    content: m.content || m.body || "",
    type: m.type || "TEXT",
    senderId: m.senderId,
    receiverId: m.receiverId || "",
    createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : new Date().toISOString(),
    sender: m.sender
      ? { id: m.sender.id, name: m.sender.name, avatarUrl: m.sender.avatarUrl || null, role: m.sender.role }
      : { id: "", name: "User", role: "USER" } as any,
    receiver: m.receiver
      ? { id: m.receiver.id, name: m.receiver.name, avatarUrl: m.receiver.avatarUrl || null, role: m.receiver.role }
      : { id: "", name: "User", role: "USER" } as any,
    conversationId: m.conversationId,
    reactions: Array.isArray(m.reactions) ? m.reactions : undefined,
    ...(typeof m.clientId === "string" ? { clientId: m.clientId } : {}),
  };
}

