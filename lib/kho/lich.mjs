// lib/kho/lich.mjs — QUY ƯỚC LỊCH của thư viện người nổi tiếng: MỘT nguồn cho lá số vẽ, bước chọn giờ và 23 chương luận
// (docs/luat/thu-vien-nguoi-noi-tieng.md §4). Henry chốt 2026-12-08 (thay quyết định 2026-12-07):
//
//   · NGƯỜI CÓ GIỜ SINH (`birth_time`): lập ĐÚNG như form app-tuvi — giờ đồng hồ + NƠI SINH, `NoiSinh.quyDoi` quy về giờ VN (UTC+7)
//     hoặc giờ + lịch cn/kr/jp. Mỹ/Âu cũng quy đổi (người sinh ở Los Angeles 10:00 → 01:00 ngày hôm sau theo giờ VN).
//     Sinh ở VN: đường cũ `toVnHour` của form (không qua quyDoi).
//   · NGƯỜI KHÔNG CÓ GIỜ (estimated): GIỮ NGUYÊN như hororacle (`asRecorded`, lịch vn) — canh do engine chọn
//     (`xacDinhGio`, `kho_ho_so.gio`), không có giờ đồng hồ để quy đổi.
//
// Nơi sinh = `noi: { iso, tz }` (ISO 3166-1 alpha-2 + múi IANA) lấy từ `kho_ho_so.noi` — dữ liệu do hororacle dựng từ Wikidata.
// CHƯA có dữ liệu đó ⇒ người có giờ mà thiếu `noi` bị TỪ CHỐI (ném `KhoThieuNoiSinh`), KHÔNG đoán từ tên nước: tên nước
// trong celeb_births không khớp NoiSinh.NUOC ("Vương quốc Liên hiệp Anh…" ≠ "Anh") và nước nhiều múi (US, RU…) đoán sai múi
// là sai lá số. Route PHẢI bắt lỗi này ⇒ 503 không cache (công tắc `kho.trang` còn TẮT tới khi nạp xong `noi`).
//
// Ai cần "lá số của người này lúc giờ h" PHẢI đi qua đây; bộ dò `check:kho` cấm `asRecorded` ở nơi khác trong lib/kho.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const req = createRequire(join(process.cwd(), 'package.json'));
const NoiSinh = req('./public/tools-shared/noi-sinh.js');
const MA_CO_SAN = new Set(NoiSinh.NUOC.map((n) => n[0]));

export class KhoThieuNoiSinh extends Error {}

/** Người này có giờ sinh thật (⇒ đi đường quy đổi nơi sinh)? */
export const coGioSinh = (r) => !!r.birth_time;

/**
 * Nơi sinh đã chuẩn hoá cho engine: { country, tz? } — `country` là mã trong NoiSinh.NUOC ('VN' nếu sinh ở VN),
 * nước ngoài danh sách ⇒ 'XX' + `tz` (đường "Nơi khác (chọn múi giờ)" của form). Ném KhoThieuNoiSinh khi thiếu/sai.
 */
export function noiSinhChoEngine(noi) {
  const iso = noi && typeof noi.iso === 'string' ? noi.iso.toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(iso)) throw new KhoThieuNoiSinh('thiếu mã nước (kho_ho_so.noi.iso)');
  if (iso === 'VN') return { country: 'VN' };
  const tz = typeof noi.tz === 'string' && noi.tz ? noi.tz : undefined;
  if (MA_CO_SAN.has(iso) && iso !== 'XX') {
    // Nước nhiều múi mà không biết múi ⇒ quyDoi lấy múi đầu: sai âm thầm ⇒ từ chối. Nước một múi thì không cần.
    const mui = NoiSinh.vungCuaNuoc(iso);
    if (!tz && mui.length > 1)
      throw new KhoThieuNoiSinh(`nước ${iso} nhiều múi giờ mà thiếu múi IANA`);
    return tz ? { country: iso, tz } : { country: iso };
  }
  if (!tz) throw new KhoThieuNoiSinh(`nước ${iso} ngoài danh sách mà thiếu múi IANA`);
  return { country: 'XX', tz };
}

/** Lịch ('vn' | 'cn' | 'kr' | 'jp') mà người này được lập theo quy ước thư viện. */
export function lichThuVien(r) {
  if (!coGioSinh(r)) return 'vn';
  const { country } = noiSinhChoEngine(r.noi);
  return country === 'VN' || country === 'XX' ? 'vn' : (NoiSinh.LICH_THEO_NUOC[country] ?? 'vn');
}

/**
 * Tham số cho `engine.computeChart` của lá số người này lúc giờ đồng hồ `hour`.
 * `r` = { birth_date: 'YYYY-MM-DD', gender, birth_time: 'HH:MM:SS' | null, noi?: { iso, tz } }.
 */
export function chartInput(r, hour, minute = 0) {
  const [y, m, d] = r.birth_date.split('-').map(Number);
  const gender = r.gender === 'nu' ? 'nu' : 'nam';
  const base = { y, m, d, hour, minute, gender };
  return coGioSinh(r) ? { ...base, ...noiSinhChoEngine(r.noi) } : { ...base, asRecorded: true };
}

/** Cùng lá số, dạng `birth` của bộ ghép (composer/compose.mjs): { day, month, year, hour, minute, gender, country?, tz?, asRecorded? }. */
export function birthChoComposer(r, hour, minute = 0) {
  const c = chartInput(r, hour, minute);
  const b = { year: c.y, month: c.m, day: c.d, hour, minute, gender: c.gender };
  if (c.asRecorded) return { ...b, asRecorded: true };
  return c.tz ? { ...b, country: c.country, tz: c.tz } : { ...b, country: c.country };
}
