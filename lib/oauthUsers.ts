import crypto from "crypto";
import prisma from "@/lib/prisma";

// Tài khoản tạo qua Google/Apple: mật khẩu là chuỗi đánh dấu "oauth:" (KHÔNG
// phải hash bcrypt → không ai đăng nhập bằng mật khẩu vào được). Chưa chọn
// vai trò/khu vực → bắt buộc qua /auth/complete trước khi dùng app.
export const OAUTH_PASSWORD_PREFIX = "oauth:";

// Facebook lập bằng SỐ ĐIỆN THOẠI (rất phổ biến ở VN) không trả email → trước đây báo lỗi "không có email" và không
// đăng ký được. Giờ: khoá tài khoản theo id Facebook (ổn định, duy nhất theo app) bằng 1 địa chỉ KHÔNG BAO GIỜ gửi được
// (đuôi .invalid — RFC 2606; lib/email.ts bỏ qua). Không trùng được email thật của ai → không chiếm được tài khoản người khác.
export const NO_EMAIL_DOMAIN = "users.bitpawos.invalid";
export function facebookNoEmailAddress(providerAccountId: string): string | null {
  const id = String(providerAccountId || "").trim();
  return /^[0-9]{3,40}$/.test(id) ? `fb.${id}@${NO_EMAIL_DOMAIN}` : null;
}
export const isNoEmailAddress = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(`@${NO_EMAIL_DOMAIN}`);

export function needsOnboarding(u: { password: string | null; state: string | null }): boolean {
  return !!u.password?.startsWith(OAUTH_PASSWORD_PREFIX) && !u.state;
}

/** Tìm theo email (liên kết luôn tài khoản cũ cùng email đã xác minh), chưa có thì tạo mới. */
export async function findOrCreateOAuthUser(p: { email: string; name?: string | null; image?: string | null }) {
  const email = p.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, password: true, state: true } });
  if (existing) return existing;
  const name = (p.name || email.split("@")[0]).trim().slice(0, 80) || "PawNail member";
  // Ảnh từ Google (lh3.googleusercontent.com) không nằm trong CSP img-src → bỏ, dùng chữ cái đầu.
  return prisma.user.create({
    data: { email, name, password: OAUTH_PASSWORD_PREFIX + crypto.randomBytes(24).toString("hex"), role: "TECHNICIAN", avatarUrl: null },
    select: { id: true, role: true, password: true, state: true },
  });
}
