import { NextResponse } from "next/server";

// Bản đang chạy trên máy chủ (commit của lần deploy) — components/AppUpdateWatcher so với bản lúc mở trang để tab mở lâu
// tự tải bản mới. Không cần đăng nhập, không lộ gì ngoài mã commit rút gọn.
export const dynamic = "force-dynamic";

export function GET() {
  const v = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "dev").slice(0, 12);
  return NextResponse.json({ v }, { headers: { "Cache-Control": "no-store" } });
}
