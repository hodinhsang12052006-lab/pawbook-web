"use client";

import { signOut } from "next-auth/react";
import { releasePushOnSignOut } from "@/lib/pushClient";
import { safeInternalPath } from "@/lib/safeRedirect";
import { localeHref } from "@/lib/i18n/localeHref";
import { tr } from "@/lib/i18n/tr";

// Đăng xuất của PawNail (mọi nút Đăng xuất + sau khi xoá tài khoản): gỡ thiết bị này khỏi thông báo đẩy của tài khoản
// đang đăng xuất + xoá dữ liệu chat app Android đã lưu (điện thoại dùng chung ở tiệm không còn hiện tin của người trước).
//
// MƯỢT (12/2026): trước đây bấm "Đăng xuất" thì màn hình đứng yên tới ~2–3 s (chờ gỡ thông báo đẩy tới 1,5 s → lấy
// CSRF → POST signout → next-auth tải lại phiên → tải lại trang) — người dùng tưởng app treo. Giờ:
//   1. lớp "Đang đăng xuất…" hiện NGAY khung hình kế tiếp (DOM thuần, không chờ React);
//   2. gỡ thông báo đẩy chạy SONG SONG (phiên JWT: yêu cầu đã gửi kèm cookie vẫn hợp lệ dù phiên bị xoá ngay sau);
//   3. CSRF + POST signout tự gọi (2 lượt mạng, bỏ lượt tải lại phiên thừa của next-auth), báo các tab khác như next-auth;
//   4. chuyển trang ngay khi cookie phiên đã xoá.
const RELEASE_GRACE_MS = 400;

function showSigningOut() {
  try {
    if (document.querySelector("[data-signing-out]")) return;
    const el = document.createElement("div");
    el.setAttribute("data-signing-out", "");
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.style.cssText =
      "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;" +
      "background:rgb(18 11 20 / 0.82);color:#f6f0f5;font:600 15px/1.4 var(--font-pn),system-ui,sans-serif;opacity:0;transition:opacity 140ms ease-out;";
    const ring = document.createElement("span");
    ring.style.cssText =
      "width:28px;height:28px;border-radius:999px;border:2.5px solid rgb(255 240 246 / 0.18);border-top-color:#f59bbe;animation:pn-so-spin 700ms linear infinite;";
    const label = document.createElement("span");
    label.textContent = tr("Đang đăng xuất…", "Signing out…");
    const style = document.createElement("style");
    style.textContent = "@keyframes pn-so-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){[data-signing-out] span{animation:none!important}}";
    el.append(style, ring, label);
    document.body.appendChild(el);
    requestAnimationFrame(() => (el.style.opacity = "1"));
  } catch {}
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function appSignOut(options?: Parameters<typeof signOut>[0]) {
  if (typeof window === "undefined") return signOut(options);
  // redirect: false = nơi gọi tự điều hướng (có thể là chuyển trang mềm) → không phủ lớp "Đang đăng xuất…" (sẽ nằm lại)
  if (options?.redirect !== false) showSigningOut();
  const release = releasePushOnSignOut().catch(() => {});
  try {
    localStorage.removeItem("pn_authed");
    document.documentElement.removeAttribute("data-authed");
  } catch {}
  // Xoá tài khoản (trang Hồ sơ) tự điều hướng sau đó — giữ đường next-auth, chỉ không chờ gỡ thông báo đẩy quá lâu
  if (options?.redirect === false) {
    await Promise.race([release, wait(1500)]);
    return signOut(options);
  }
  const dest = safeInternalPath(options?.callbackUrl, window.location.origin) || localeHref("/");
  try {
    const csrf = await fetch("/api/auth/csrf", { cache: "no-store" }).then((r) => r.json() as Promise<{ csrfToken?: string }>);
    const res = await fetch("/api/auth/signout", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ csrfToken: csrf.csrfToken || "", callbackUrl: dest, json: "true" }),
    });
    if (!res.ok) throw new Error(`signout ${res.status}`);
    // Báo các tab khác đang mở (giống next-auth broadcast) → chúng tự cập nhật trạng thái đăng xuất
    try {
      localStorage.setItem("nextauth.message", JSON.stringify({ event: "session", data: { trigger: "signout" }, timestamp: Math.floor(Date.now() / 1000) }));
    } catch {}
  } catch {
    await signOut({ ...options, redirect: false }).catch(() => {});
  }
  await Promise.race([release, wait(RELEASE_GRACE_MS)]);
  window.location.replace(dest);
}
