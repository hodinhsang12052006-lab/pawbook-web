"use client";

// Thanh đầu khung chat (tách khỏi MessagesContent): người đang chat, trạng thái hoạt động / đang soạn, nút gọi, menu ⋮.
// React.memo + menu ⋮ giữ state riêng → gửi / nhận tin, gõ phím không vẽ lại thanh này.
import React, { memo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Flag, MoreVertical, Palette, Phone, ShieldCheck, ShieldOff, Users, Video } from "lucide-react";
import { avatarSrc } from "@/lib/avatar";
import { useIsOnline, useOnlineCount, lastActiveLabel } from "@/lib/presence";
import { preloadCallSdk } from "@/lib/callPreload";
import { useCallManager } from "@/lib/CallManagerContext";
import VerifiedBadge, { isVerifiedRole } from "@/components/ui/VerifiedBadge";
import { CS } from "@/lib/i18n/chatStrings";
import { tr } from "@/lib/i18n/tr";
import { useTr } from "@/lib/i18n/useTr";
import { PresenceAvatar, TypingDots, ROLE_VI, type ActiveChatType } from "./chatShared";

type Props = {
  chat: ActiveChatType;
  bubble: boolean;
  locale: string;
  typing: boolean;
  connLost: boolean;
  partnerLastActiveAt: string | null;
  phoneVerified: boolean;
  /** chấm nhỏ trên nút ⋮ cho tới khi mở bảng hình nền lần đầu */
  wpSeen: boolean;
  blocked: boolean;
  blockBusy: boolean;
  onBack: () => void;
  onWallpaper: () => void;
  onReport: () => void;
  onToggleBlock: () => void;
  /** Nhóm: số thành viên, số người đang họp, mở bảng thành viên + lịch, mở cuộc họp nhóm */
  groupMembers?: number;
  /** Nhóm: thành viên (trừ mình) — đếm người đang online + hàng ảnh đại diện chồng nhau */
  groupPeople?: { id: string; name: string | null; avatarUrl: string | null }[];
  meetingCount?: number;
  /** tên lịch họp đã hẹn đang tới giờ */
  scheduledLive?: string | null;
  onGroupInfo?: () => void;
  onGroupMeet?: () => void;
};

function ChatHeader({ chat, bubble, locale, typing, connLost, partnerLastActiveAt, phoneVerified, wpSeen, blocked, blockBusy, onBack, onWallpaper, onReport, onToggleBlock, groupMembers, groupPeople, meetingCount = 0, scheduledLive, onGroupInfo, onGroupMeet }: Props) {
  useTr(); // render lại khi đổi VI/EN
  const [showChatMenu, setShowChatMenu] = useState(false);
  const { startCall } = useCallManager();
  // Trạng thái THẬT của đối phương đang chat.
  // Chỉ theo dõi online khi đã có cuộc trò chuyện chung (server từ chối người lạ).
  const partnerOnline = useIsOnline(!chat.isGroup && chat.conversationId ? chat.id : null);
  const peopleIds = chat.isGroup && !bubble && groupPeople ? groupPeople.map((p) => p.id) : [];
  const onlineCount = useOnlineCount(peopleIds);
  const call = (kind: "audio" | "video") =>
    startCall({ id: chat.id, name: chat.name, avatarUrl: chat.avatarUrl, isGroup: chat.isGroup, conversationId: chat.conversationId }, kind);
  const openWallpaper = () => {
    setShowChatMenu(false);
    onWallpaper();
  };

  return (
    <div className="pn-glass-bar relative flex flex-none items-center justify-between gap-3 px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-4 sm:py-3 z-10">
      <div className="flex items-center gap-3">
        {!bubble && (
        <button
          onClick={onBack}
          aria-label={tr("Quay lại danh sách", "Back to chats")}
          className="m-back -ml-1 mr-0.5 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-slate-200 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white md:hidden"
        >
          <ArrowLeft className="h-4 w-4" /><span className="sr-only">{locale === "vi" ? tr("Quay lại", "Back") : "Back"}</span>
        </button>
        )}
        <div className="relative flex-shrink-0">
          {chat.isGroup ? (
            <button type="button" onClick={onGroupInfo} aria-label={tr("Thành viên & lịch làm việc", "Members & schedule")} className="m-head-link flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {chat.avatarUrl ? <img src={chat.avatarUrl} alt="" className="h-full w-full object-cover" data-group-avatar /> : <Users className="h-5 w-5 text-fuchsia-300" />}
            </button>
          ) : (
            <PresenceAvatar watch={!!chat.conversationId} userId={chat.id} src={avatarSrc(chat.avatarUrl, chat.name, chat.id)} alt={chat.name} size="h-10 w-10" />
          )}
        </div>
        <div className="min-w-0">
          <h3 className="flex min-w-0 items-center gap-1 text-sm font-bold text-slate-100">
            {/* Điện thoại: chạm vào tên để xem hồ sơ (chỗ chật, ẩn chữ "Xem hồ sơ" để không đè nút gọi). */}
            {chat.isGroup ? (
              <button type="button" onClick={onGroupInfo} data-group-title className="m-head-link truncate text-left hover:text-pink-200">{chat.name}</button>
            ) : (
              <Link href={`/profile/${chat.id}`} className="truncate hover:text-pink-200">{chat.name}</Link>
            )}
            {!chat.isGroup && isVerifiedRole(chat.role) && <VerifiedBadge className="h-4 w-4" />}
            {!chat.isGroup && phoneVerified && <ShieldCheck aria-label={tr(" SĐT đã xác minh", " Phone verified").trim()} className="h-3.5 w-3.5 flex-shrink-0 text-emerald-300" />}
          </h3>
          {/* Trước đây chấm xanh "đang hoạt động" hiện cứng cho MỌI người
              (app không theo dõi online) — bỏ, thay bằng thông tin thật. */}
          <div className="mt-0.5 flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-[11px] text-slate-400">
            {typing ? (
              <span className="flex items-center gap-1.5 font-semibold text-pink-300">
                {tr("Đang soạn tin ", "Typing ")}<TypingDots />
              </span>
            ) : chat.isGroup ? (
              meetingCount > 0 && !bubble ? (
                <button type="button" onClick={onGroupMeet} data-meeting-live className="m-head-link flex items-center gap-1.5 font-semibold text-emerald-300 hover:text-emerald-200">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />{tr(`Đang họp · ${meetingCount} người — Tham gia`, `Meeting · ${meetingCount} — Join`)}
                </button>
              ) : scheduledLive && !bubble ? (
                <button type="button" onClick={onGroupMeet} data-meeting-scheduled className="m-head-link flex min-w-0 items-center gap-1.5 font-semibold text-emerald-300 hover:text-emerald-200">
                  <span className="h-2 w-2 flex-shrink-0 animate-pulse rounded-full bg-emerald-400" /><span className="truncate">{tr(`Tới giờ họp: ${scheduledLive} — Tham gia`, `Meeting time: ${scheduledLive} — Join`)}</span>
                </button>
              ) : (
                <button type="button" onClick={onGroupInfo} data-group-sub className="m-head-link flex min-w-0 items-center gap-1.5 hover:text-slate-200">
                  {groupMembers ? (
                    <>
                      <span>{tr(`${groupMembers} thành viên`, `${groupMembers} members`)}</span>
                      {onlineCount > 0 && (
                        <span className="flex items-center gap-1 font-semibold text-emerald-300" data-group-online={onlineCount}>
                          <span aria-hidden className="font-normal text-slate-500">·</span>
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          {tr(`${onlineCount} đang online`, `${onlineCount} online`)}
                        </span>
                      )}
                      <span aria-hidden className="text-slate-500">·</span>
                      <span className="truncate">{tr("Lịch làm việc", "Schedule")}</span>
                    </>
                  ) : (
                    tr("Nhóm trò chuyện", "Group chat")
                  )}
                </button>
              )
            ) : (
              <>
                {partnerOnline ? (
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />{tr(" Đang hoạt động", " Active now")}
                  </span>
                ) : connLost ? (
                  <span>{CS.connecting()}</span>
                ) : (
                  <span>{lastActiveLabel(partnerLastActiveAt) || ROLE_VI()[chat.role] || tr("Thành viên", "Member")}</span>
                )}
                <span className="hidden text-slate-600 sm:inline">·</span>
                <Link href={`/profile/${chat.id}`} className="hidden font-semibold text-pink-300 hover:text-pink-200 sm:inline">
                  {tr("Xem hồ sơ", "View profile")}
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Trigger buttons only — the CallManager instance itself is
          mounted once, globally, at the root layout (see
          lib/CallManagerContext.tsx) so it survives this header
          disappearing entirely (e.g. mobile "Back" clears activeChat
          mid-call, or navigating away from /messages altogether). */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={openWallpaper}
          className="hidden h-10 w-10 items-center justify-center rounded-full text-pink-400 transition-colors hover:bg-white/[0.06] hover:text-pink-300 sm:flex"
          title={tr("Đổi chủ đề đoạn chat", "Change chat theme")}
          aria-label={tr("Đổi chủ đề đoạn chat", "Change chat theme")}
        >
          <Palette className="h-5 w-5" />
        </button>
        {/* Bong bóng chat: không gọi trong cửa sổ nhỏ (cuộc gọi đến / đi thuộc app chính) */}
        {!chat.isGroup && !bubble && (
          <>
            <button
              onPointerEnter={preloadCallSdk}
              onClick={() => call("audio")}
              className="flex h-10 w-10 items-center justify-center rounded-full text-pink-400 transition-colors hover:bg-white/[0.06] hover:text-pink-300"
              title={tr("Cuộc gọi thoại bảo mật", "Secure voice call")}
            >
              <Phone className="h-5 w-5" />
            </button>
            <button
              onPointerEnter={preloadCallSdk}
              onClick={() => call("video")}
              className="flex h-10 w-10 items-center justify-center rounded-full text-pink-400 transition-colors hover:bg-white/[0.06] hover:text-pink-300"
              title={tr("Cuộc gọi video thời gian thực", "Live video call")}
            >
              <Video className="h-[22px] w-[22px]" />
            </button>
          </>
        )}

        {/* Nhóm: họp video nhóm + thành viên & lịch làm việc (không có trong cửa sổ bong bóng) */}
        {chat.isGroup && !bubble && (
          <>
            {groupPeople && groupPeople.length > 0 && (
              <button type="button" onClick={onGroupInfo} data-group-faces aria-label={tr("Xem thành viên", "View members")} className="m-head-faces mr-1 hidden items-center rounded-full px-1.5 transition-colors hover:bg-white/[0.06] lg:flex">
                {groupPeople.slice(0, 5).map((p, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  // Tài khoản nội bộ dùng logo B làm ảnh đại diện → hàng mặt 5 logo giống hệt nhau; dùng chữ cái tên cho phân biệt
                  <img key={p.id} src={avatarSrc(p.avatarUrl === "/logo_b.jpg" ? null : p.avatarUrl, p.name || "", p.id)} alt="" title={p.name || ""} className={`h-7 w-7 rounded-full object-cover ring-2 ring-[#241b29] ${i ? "-ml-2" : ""}`} />
                ))}
                {groupPeople.length > 5 && (
                  <span className="-ml-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-slate-700 px-1.5 text-[11px] font-bold text-slate-100 ring-2 ring-[#241b29]">+{groupPeople.length - 5}</span>
                )}
              </button>
            )}
            <button type="button" onClick={onGroupMeet} data-group-meet-btn className="flex h-10 w-10 items-center justify-center rounded-full text-pink-400 transition-colors hover:bg-white/[0.06] hover:text-pink-300" title={tr("Họp nhóm video", "Group video meeting")} aria-label={tr("Họp nhóm video", "Group video meeting")}>
              <Video className="h-[22px] w-[22px]" />
            </button>
            <button type="button" onClick={onGroupInfo} data-group-info-btn className="flex h-10 w-10 items-center justify-center rounded-full text-pink-400 transition-colors hover:bg-white/[0.06] hover:text-pink-300" title={tr("Thành viên & lịch làm việc", "Members & schedule")} aria-label={tr("Thành viên & lịch làm việc", "Members & schedule")}>
              <Users className="h-5 w-5" />
            </button>
          </>
        )}

        {/* ⋮ — cả chat 1-1 lẫn nhóm (nhóm: chỉ có Hình nền) */}
        <div className="relative">
          <button
            onClick={() => setShowChatMenu((v) => !v)}
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-pink-400 transition-colors hover:bg-white/[0.06] hover:text-pink-300"
            title={tr("Thêm tùy chọn", "More options")}
            aria-label={tr("Thêm tùy chọn", "More options")}
            aria-haspopup="menu"
            aria-expanded={showChatMenu}
          >
            <MoreVertical className="h-5 w-5" />
            {!wpSeen && <span aria-hidden className="pn-menu-dot" />}
          </button>

          {showChatMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowChatMenu(false)} />
              <div role="menu" className="absolute right-0 top-full mt-2 z-50 w-48 rounded-xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden animate-fadeIn">
                <button
                  role="menuitem"
                  onClick={openWallpaper}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-left text-xs font-bold text-slate-300 hover:bg-slate-850 transition-colors"
                >
                  <Palette className="h-4 w-4 text-pink-400" />{tr(" Hình nền đoạn chat", " Chat wallpaper")}
                </button>
                {!chat.isGroup && (
                  <>
                    <button
                      role="menuitem"
                      onClick={() => { setShowChatMenu(false); onReport(); }}
                      className="w-full flex items-center gap-2.5 px-4 py-3 text-left text-xs font-bold text-slate-300 hover:bg-slate-850 transition-colors"
                    >
                      <Flag className="h-4 w-4 text-amber-400" />{tr(" Báo cáo người dùng", " Report user")}
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => { if (!blockBusy) setShowChatMenu(false); onToggleBlock(); }}
                      disabled={blockBusy}
                      className="w-full flex items-center gap-2.5 px-4 py-3 text-left text-xs font-bold text-red-400 hover:bg-slate-850 transition-colors disabled:opacity-50"
                    >
                      {blocked ? (
                        <><ShieldCheck className="h-4 w-4" />{tr(" Bỏ chặn người dùng", " Unblock user")}</>
                      ) : (
                        <><ShieldOff className="h-4 w-4" />{tr(" Chặn người dùng", " Block user")}</>
                      )}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(ChatHeader);
