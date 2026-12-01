"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Copy } from "lucide-react";
import { chromeIntentUrl, isAndroidUa, isInAppBrowser } from "@/lib/inAppBrowser";
import { tr } from "@/lib/i18n/tr";
import { useTr } from "@/lib/i18n/useTr";

// Trang mời thử app (/android-beta) mở từ Zalo / Messenger / Facebook: trình duyệt trong app thường CHƯA đăng nhập Gmail
// → "Tham gia nhóm" Google / trang chọn làm người thử trên Google Play không bấm được — người thử tưởng link hỏng.
// Nhắc mở bằng Chrome (Android: 1 chạm) hoặc Safari, kèm sao chép link.
export default function InAppOpenInChrome() {
  useTr();
  const [show, setShow] = useState(false);
  const [android, setAndroid] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setShow(isInAppBrowser());
      setAndroid(isAndroidUa());
    }, 0);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div role="alert" data-beta-inapp="" className="rounded-2xl bg-amber-400/[0.08] p-4 text-sm leading-relaxed text-amber-50 ring-1 ring-amber-300/25">
      <p className="font-semibold">{tr("Bạn đang mở trong Zalo / Messenger / Facebook.", "You're inside Zalo / Messenger / Facebook.")}</p>
      <p className="mt-1 text-amber-100/80">
        {tr(
          "Trình duyệt này chưa đăng nhập Gmail nên không tham gia được. Mở trang bằng Chrome (đăng nhập đúng Gmail trên CH Play) rồi làm 3 bước bên dưới.",
          "This browser isn't signed in to Google, so joining won't work. Open this page in Chrome (signed in with the Gmail you use on Google Play), then do the 3 steps below.",
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {android && (
          <a href={chromeIntentUrl(window.location.href)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-slate-900">
            <ExternalLink className="h-4 w-4" aria-hidden />
            {tr("Mở bằng Chrome", "Open in Chrome")}
          </a>
        )}
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true)).catch(() => {})}
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/15"
        >
          <Copy className="h-4 w-4" aria-hidden />
          {copied ? tr("Đã sao chép link", "Link copied") : tr("Sao chép link", "Copy link")}
        </button>
      </div>
    </div>
  );
}
