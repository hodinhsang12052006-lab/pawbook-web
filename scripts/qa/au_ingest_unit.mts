// Tin tuyển thợ ở ÚC từ bot nhóm Facebook (bài thật trong log 01/12/2026 — đã bỏ thông tin không cần): bot gửi kèm
// country "Úc (Australia)" → nhận đúng thị trường, đoán bang từ khu (kể cả gõ sai), tên khu chuẩn.
//   npx tsx scripts/qa/au_ingest_unit.mts
import { prepareIngest } from "../../lib/jobIngest/ingest";

let fail = 0;
const check = (id: string, name: string, ok: boolean, info?: unknown) => {
  console.log(`${ok ? "✅" : "❌"} ${id} ${name}${ok ? "" : ` — ${JSON.stringify(info)}`}`);
  if (!ok) fail++;
};
type Out = { ok: boolean; market?: string; state?: string; city?: string; phone?: string; reason?: string };
const run = (phone: string, country: string, text: string): Out => {
  const r = prepareIngest({ text, phone, country, market: /úc/i.test(country) ? "AU" : "US" } as never, new Set());
  if (r.status !== "ok") return { ok: false, reason: (r as { reason?: string }).reason };
  const d = (r as unknown as { data: { market: string; state: string; city: string; phone: string } }).data;
  return { ok: true, market: d.market, state: d.state, city: d.city, phone: d.phone };
};

const a = run("0434 344 112", "Úc (Australia)", "Tiệm nail tìm thợ bột, builder gel, full time, partime. Làm được thứ 7. Có đưa đón vùng St Alban. Please call 0434344112");
check("A1", "St Alban (thiếu s) → VIC, tên khu chuẩn St Albans, số Úc", a.ok && a.market === "AU" && a.state === "VIC" && a.city === "St Albans" && a.phone === "0434 344 112", a);
const b = run("0402 996 661", "Úc (Australia)", "Cần thợ bột, gel, có đưa đón từ Caramatta. Việc làm quanh năm. Contact Chị Lily 0402996661");
check("A2", "Caramatta (gõ sai) → NSW, 'Cabramatta'", b.ok && b.market === "AU" && b.state === "NSW" && b.city === "Cabramatta", b);
const c = run("0412 561 561", "Úc (Australia)", "Cần thợ nail TCN, thợ bột, builder gel. Shop nail ở Carlton. Gần train, tram. Ib sdt 0412561561");
check("A3", "Carlton → VIC", c.ok && c.state === "VIC" && c.city === "Carlton", c);
const d = run("0422 682 468", "Mỹ (USA)", "Shop mình ở khu vực gần city cần thợ nail, hỗ trợ tiền đi lại. Gọi số 0422682468");
check("A4", "Bot cũ gửi nhầm 'Mỹ' cho số Úc → vẫn bỏ (không đăng số Úc vào tin Mỹ)", !d.ok, d);
const e = run("(714) 260-1031", "Mỹ (USA)", "Tiệm nail Houston TX cần thợ bột gấp, lương cao, gọi (714) 260-1031");
check("A5", "Tin Mỹ không đổi: Houston → TX", e.ok && e.market === "US" && e.state === "TX", e);
const f = run("(213) 555-0147", "Mỹ (USA)", "Tiệm nail ở Carlton cần thợ, gọi (213) 555-0147 — Los Angeles CA");
check("A6", "Khu Úc (Carlton) KHÔNG lấn sang tin Mỹ", f.ok ? f.market === "US" && f.state === "CA" : true, f);

if (fail) {
  console.log(`\n${fail} lỗi`);
  process.exit(1);
}
console.log("\n6/6 PASS");
