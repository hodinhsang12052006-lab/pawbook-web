// Bản lưu tin trên máy ↔ máy chủ: tin đã xoá trên máy chủ không được hiện mãi từ bản lưu (VD tin chào mừng mẫu đã xoá).
//   npx tsx scripts/qa/chat_cache_reconcile_unit.mts
import { mergeFresh, type MessageType } from "../../components/chat/chatShared";

let fail = 0;
const check = (id: string, name: string, ok: boolean, info: unknown) => {
  console.log(`${ok ? "✅" : "❌"} ${id} ${name}${ok ? "" : ` — ${JSON.stringify(info)}`}`);
  if (!ok) fail++;
};
const m = (id: string, min: number, extra: Partial<MessageType> = {}) =>
  ({ id, createdAt: new Date(Date.UTC(2026, 10, 28, 10, min)).toISOString(), content: id, senderId: "u", type: "TEXT", ...extra }) as MessageType;
const ids = (l: MessageType[]) => l.map((x) => x.id).join(",");

const disk = [m("welcome", 0, { sender: { name: "Bitpaw 1" } } as never), m("a", 5), m("b", 6)];
const server = [m("a", 5), m("b", 6)];
check("C1", "Toàn bộ lịch sử từ máy chủ: tin 'welcome' đã xoá → bỏ khỏi bản lưu", ids(mergeFresh(disk, server, false)) === "a,b", ids(mergeFresh(disk, server, false)));
check("C2", "Còn trang cũ hơn: tin cũ hơn trang này giữ nguyên (chưa biết), tin trong khoảng mà mất → bỏ",
  ids(mergeFresh([m("old", 1), m("c", 6), m("gone", 7)], [m("c", 6), m("d", 8)], true)) === "old,c,d", ids(mergeFresh([m("old", 1), m("c", 6), m("gone", 7)], [m("c", 6), m("d", 8)], true)));
check("C3", "Tin vừa tới qua realtime (mới hơn trang) + tin đang gửi / gửi lỗi → giữ",
  ids(mergeFresh([m("a", 5), m("live", 9), m("temp-1", 8, { isOptimistic: true }), m("x", 4, { sendError: true })], [m("a", 5)], false)) === "x,a,live,temp-1",
  ids(mergeFresh([m("a", 5), m("live", 9), m("temp-1", 8, { isOptimistic: true }), m("x", 4, { sendError: true })], [m("a", 5)], false)));
const renamed = mergeFresh([m("a", 5, { content: "cũ" })], [m("a", 5, { content: "mới" })], false);
check("C4", "Cùng 1 tin: bản máy chủ thắng (tên / nội dung mới)", renamed.length === 1 && renamed[0].content === "mới", renamed);
check("C5", "Máy chủ trả rỗng + không còn trang cũ (đã xoá hết) → bỏ tin cũ trên máy", ids(mergeFresh([m("a", 5)], [], false)) === "", null);

if (fail) {
  console.log(`\n${fail} lỗi`);
  process.exit(1);
}
console.log("\n5/5 PASS");
