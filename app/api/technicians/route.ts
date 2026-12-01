import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { realOnly } from "@/lib/demo";
import { Market } from "@prisma/client";
import { canonicalSkills } from "@/lib/nailVocab";

// GET /api/technicians?market=US&state=CA&city=... — lưới portfolio thợ đang rảnh
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const market = searchParams.get("market");
    const state = searchParams.get("state");
    const city = searchParams.get("city");

    // Thợ THẬT (không thợ mẫu). Có ảnh tác phẩm lên trước; chưa có ảnh nhưng đã ghi tay nghề / số năm kinh nghiệm vẫn hiện
    // (thẻ có nền riêng + tay nghề, components/technicians/TechnicianGrid NoMediaCover) — 12/2026: chỉ lấy thợ CÓ ẢNH làm
    // tab Thợ trống trơn trên production (chưa thợ thật nào up ảnh) dù đã có thợ thật đăng ký.
    const real = { user: realOnly() };
    const withPhotos: any = { ...real, NOT: [{ portfolioImages: "[]" }, { portfolioImages: "" }] };
    const noPhotos: any = { ...real, OR: [{ portfolioImages: "[]" }, { portfolioImages: "" }], AND: [{ OR: [{ NOT: { specialties: "" } }, { yearsOfExperience: { gt: 0 } }] }] };
    const where: any = {};
    if (market === "US" || market === "AU") where.market = market as Market;
    if (state) where.state = state;
    if (city) where.city = { contains: city };

    const query = (w: any, take: number) => prisma.technicianProfile.findMany({
      where: { ...w, ...where },
      // KHÔNG select `phone` ở đây — đây là endpoint danh sách công khai,
      // không cần đăng nhập. Số điện thoại thợ chỉ được lộ ra sau khi chủ
      // tiệm hoàn tất "Mở khóa liên hệ" (xem app/api/unlock/route.ts); trả
      // thẳng phone ở đây từng làm tính năng trả phí đó vô nghĩa và phát tán
      // SĐT hàng loạt (tối đa 100 thợ/request) cho bất kỳ ai gọi API.
      include: {
        user: { select: { id: true, name: true, avatarUrl: true } },
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      take,
    });
    const first = await query(withPhotos, 100);
    const profiles = first.length < 100 ? [...first, ...(await query(noPhotos, 100 - first.length))] : first;

    const safeProfiles = profiles
      .map((p) => ({
        ...p,
        specialties: canonicalSkills(p.specialties),
        portfolioImages: (() => {
          try {
            return JSON.parse(p.portfolioImages || "[]");
          } catch {
            return [];
          }
        })(),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }))
      // Có ảnh, HOẶC có tay nghề / kinh nghiệm để chủ tiệm biết thợ làm được gì
      .filter((p) => p.portfolioImages.length > 0 || p.specialties.length > 0 || (p.yearsOfExperience ?? 0) > 0);

    // Công khai, không cá nhân hoá → CDN giữ 30 giây (xem app/api/jobs).
    return NextResponse.json(safeProfiles, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch (error: any) {
    console.error("Fetch technicians API error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách thợ.", errorEn: "Couldn't load technicians." },
      { status: 500 }
    );
  }
}
