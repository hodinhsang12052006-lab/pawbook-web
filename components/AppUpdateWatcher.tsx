"use client";

import { useEffect } from "react";
import { isBubbleMode } from "@/lib/bubbleMode";

// Tab mở lâu (VD trang Tin nhắn để cả ngày trên máy tính) cứ chạy mã + dữ liệu cũ sau khi deploy: tên mới, hình nền mới,
// tin đã xoá… không hiện cho tới khi người dùng tự tải lại. Ở đây: hỏi /api/version lúc mở trang, rồi mỗi lần quay lại tab
// (tối đa 1 lần / 5 phút) + mỗi 15 phút. Có bản mới → tải lại trang ngay khi người dùng RỜI tab (không giật trước mắt họ),
// trừ khi đang gọi / họp (có luồng camera, micro), đang gõ dở hoặc có ảnh chờ gửi.
const CHECK_MS = 15 * 60_000;
const MIN_GAP_MS = 5 * 60_000;

function busy(): boolean {
  if (document.querySelector("[data-call-phase], [data-paste-preview]")) return true;
  for (const m of Array.from(document.querySelectorAll("video, audio"))) if ((m as HTMLMediaElement).srcObject) return true;
  for (const el of Array.from(document.querySelectorAll("textarea, input[type=text], input:not([type])"))) {
    if ((el as HTMLInputElement).value.trim()) return true;
  }
  return false;
}

export default function AppUpdateWatcher() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || isBubbleMode()) return;
    let base: string | null = null;
    let stale = false;
    let lastCheck = 0;
    const check = async () => {
      lastCheck = Date.now();
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const v = r.ok ? ((await r.json()) as { v?: string }).v : null;
        if (!v || v === "dev") return;
        if (base === null) base = v;
        else if (v !== base) stale = true;
      } catch {}
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        if (stale && !busy()) location.reload();
      } else if (Date.now() - lastCheck > MIN_GAP_MS) {
        void check();
      }
    };
    void check();
    const t = setInterval(() => { if (document.visibilityState === "visible") void check(); }, CHECK_MS);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return null;
}
