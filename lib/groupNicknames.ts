// Tên hiển thị TRONG NHÓM (VD "Sang ADMIN", "Lâm Kế Toán") — AppSetting "group_nicknames" = { convId: { userId: tên } },
// đặt bằng scripts/staff/create-staff-group.mts --nick. Không đổi tên tài khoản thật (VD tài khoản chính thức "PawNail Jobs").
// Trình duyệt: MessagesContent nạp bảng tên của nhóm đang mở (setGroupNicks) trước khi vẽ các dòng tin.
const store = new Map<string, Record<string, string>>();

export function setGroupNicks(convId: string | null | undefined, nicks: Record<string, string> | null | undefined) {
  if (convId && nicks) store.set(convId, nicks);
}
export function groupNick(convId: string | null | undefined, userId: string | null | undefined, fallback: string | null | undefined): string {
  return (convId && userId ? store.get(convId)?.[userId] : undefined) || fallback || "";
}
