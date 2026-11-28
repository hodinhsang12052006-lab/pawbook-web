// Nền mặc định của nhóm (nhóm nội bộ BitPaw → logo B):
//   npx tsx scripts/qa/wallpaper_group_default_unit.mts
import { BITPAW_WALLPAPER_ID, resolveChoice, type WpState } from "../../lib/chatWallpapers";

let fail = 0;
const check = (id: string, name: string, ok: boolean, info: unknown) => {
  console.log(`${ok ? "✅" : "❌"} ${id} ${name}${ok ? "" : ` — ${JSON.stringify(info)}`}`);
  if (!ok) fail++;
};
const G = "conv1";
const key = `g:${G}`;
const base: WpState = {};

check("W1", "Chưa chọn gì → nhóm BitPaw hiện nền logo B", resolveChoice(base, key, G, BITPAW_WALLPAPER_ID) === BITPAW_WALLPAPER_ID, resolveChoice(base, key, G, BITPAW_WALLPAPER_ID));
check("W2", "Nền chung của người xem (VD 'midnight') KHÔNG đè nền B của nhóm", resolveChoice({ all: "midnight" } as WpState, key, G, BITPAW_WALLPAPER_ID) === BITPAW_WALLPAPER_ID, null);
const ownDefault = { byChat: { [key]: "default" } } as WpState;
check("W3", "Từng chọn 'Mặc định' cho nhóm này → vẫn là nền B (mặc định của nhóm)", resolveChoice(ownDefault, key, G, BITPAW_WALLPAPER_ID) === BITPAW_WALLPAPER_ID, resolveChoice(ownDefault, key, G, BITPAW_WALLPAPER_ID));
const legacy = { byChat: { [G]: "default" } } as WpState;
check("W3b", "Lựa chọn cũ lưu theo conversationId = 'default' → nền B", resolveChoice(legacy, key, G, BITPAW_WALLPAPER_ID) === BITPAW_WALLPAPER_ID, null);
check("W4", "Chat thường (không có nền nhóm): 'default' vẫn là nền trơn", resolveChoice(ownDefault, key, G, null) === "default", null);

if (fail) {
  console.log(`\n${fail} lỗi`);
  process.exit(1);
}
console.log("\n5/5 PASS");
