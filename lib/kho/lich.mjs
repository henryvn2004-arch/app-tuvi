// lib/kho/lich.mjs — QUY ƯỚC LỊCH của thư viện người nổi tiếng: MỘT nguồn cho lá số vẽ, bước chọn giờ (xacDinhGio) và 23 chương
// luận (docs/luat/thu-vien-nguoi-noi-tieng.md §4). Quy ước là một CHIẾN LƯỢC thay được — Henry CHƯA chốt (2026-12-08):
//
//   'muoi-nuoc'  (MẶC ĐỊNH, giữ bản #1336): nước ∈ `NoiSinh.LICH_THEO_NUOC` ≠ VN (CN TW HK MO SG MY TH ID → cn, KR → kr,
//                JP → jp) ⇒ `quyDoi` đầy đủ; MỌI nước khác ⇒ `asRecorded` (giờ như ghi, lịch vn) y hệt hororacle.
//                Nước nhận ra theo TÊN nước (celeb_births.country), không cần dữ liệu nơi sinh.
//   'as-recorded': mọi người `asRecorded` — đúng hororacle từng byte.
//   'noi-sinh'   : người CÓ giờ (`birth_time`) ⇒ như form app-tuvi, giờ đồng hồ + NƠI SINH `noi {iso, tz}` qua `quyDoi` (Mỹ/Âu
//                cũng quy đổi; VN đi `toVnHour`); người KHÔNG giờ ⇒ `asRecorded`. Cần `kho_ho_so.noi` (hororacle dựng từ Wikidata);
//                thiếu ⇒ ném `KhoThieuNoiSinh` (không đoán từ tên nước: "Vương quốc Liên hiệp Anh…" ≠ "Anh", nước nhiều múi).
//
// Đổi quy ước = đổi `CHIEN_LUOC_MAC_DINH` ở ĐÂY (hoặc truyền tham số), không nơi nào khác. Ai cần "lá số của người này lúc giờ h" PHẢI đi
// qua `chartInput` / `birthChoComposer` / `engineTheoQuyUoc`; `check:kho` cấm `asRecorded` ở nơi khác trong lib/kho.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const req = createRequire(join(process.cwd(), 'package.json'));
const NoiSinh = req('./public/tools-shared/noi-sinh.js');
const MA_CO_SAN = new Set(NoiSinh.NUOC.map((n) => n[0]));

export const CHIEN_LUOC = ['muoi-nuoc', 'as-recorded', 'noi-sinh'];
export const CHIEN_LUOC_MAC_DINH = 'muoi-nuoc';

export class KhoThieuNoiSinh extends Error {}

const chonChienLuoc = (cl) => {
  const c = cl ?? CHIEN_LUOC_MAC_DINH;
  if (!CHIEN_LUOC.includes(c)) throw new Error(`chiến lược lịch lạ: ${c}`);
  return c;
};

// ── 'muoi-nuoc' ───────────────────────────────────────────────────────────────
/** tên nước tiếng Việt (celeb_births.country) → mã, chỉ cho nước có lịch riêng. */
const THEO_TEN = new Map(
  NoiSinh.NUOC.filter(
    (n) =>
      n[0] !== 'VN' &&
      Object.prototype.hasOwnProperty.call(NoiSinh.LICH_THEO_NUOC, n[0]) &&
      NoiSinh.LICH_THEO_NUOC[n[0]] !== 'vn'
  ).map((n) => [n[1], n[0]])
);
/** Mã nước (CN, JP…) nếu nơi sinh dùng lịch riêng, ngược lại null (⇒ asRecorded). */
export const maLichNuoc = (country) =>
  country ? (THEO_TEN.get(String(country).trim()) ?? null) : null;

// ── 'noi-sinh' ────────────────────────────────────────────────────────────────
/** Người này có giờ sinh thật? */
export const coGioSinh = (r) => !!r.birth_time;

/**
 * Nơi sinh đã chuẩn hoá cho engine: { country, tz? } — `country` là mã trong NoiSinh.NUOC ('VN' nếu sinh ở VN),
 * nước ngoài danh sách ⇒ 'XX' + `tz`. Ném KhoThieuNoiSinh khi thiếu/sai.
 */
export function noiSinhChoEngine(noi) {
  const iso = noi && typeof noi.iso === 'string' ? noi.iso.toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(iso)) throw new KhoThieuNoiSinh('thiếu mã nước (kho_ho_so.noi.iso)');
  if (iso === 'VN') return { country: 'VN' };
  const tz = typeof noi.tz === 'string' && noi.tz ? noi.tz : undefined;
  if (MA_CO_SAN.has(iso) && iso !== 'XX') {
    const mui = NoiSinh.vungCuaNuoc(iso);
    if (!tz && mui.length > 1)
      throw new KhoThieuNoiSinh(`nước ${iso} nhiều múi giờ mà thiếu múi IANA`);
    return tz ? { country: iso, tz } : { country: iso };
  }
  if (!tz) throw new KhoThieuNoiSinh(`nước ${iso} ngoài danh sách mà thiếu múi IANA`);
  return { country: 'XX', tz };
}

/** Phần "nơi sinh" của tham số engine theo chiến lược, hoặc null ⇒ asRecorded. */
function noiTheo(r, cl) {
  if (cl === 'as-recorded') return null;
  if (cl === 'muoi-nuoc') {
    const ma = maLichNuoc(r.country);
    return ma ? { country: ma } : null;
  }
  return coGioSinh(r) ? noiSinhChoEngine(r.noi) : null;
}

/** Lịch ('vn' | 'cn' | 'kr' | 'jp') mà người này được lập theo quy ước. */
export function lichThuVien(r, chienLuoc) {
  const n = noiTheo(r, chonChienLuoc(chienLuoc));
  return !n || n.country === 'VN' || n.country === 'XX'
    ? 'vn'
    : (NoiSinh.LICH_THEO_NUOC[n.country] ?? 'vn');
}

/**
 * Tham số cho `engine.computeChart` của lá số người này lúc giờ đồng hồ `hour`.
 * `r` = { birth_date: 'YYYY-MM-DD', gender, country?, birth_time?, noi?: { iso, tz } }.
 */
export function chartInput(r, hour, minute = 0, chienLuoc) {
  const [y, m, d] = r.birth_date.split('-').map(Number);
  const base = { y, m, d, hour, minute, gender: r.gender === 'nu' ? 'nu' : 'nam' };
  const n = noiTheo(r, chonChienLuoc(chienLuoc));
  return n ? { ...base, ...n } : { ...base, asRecorded: true };
}

/** Cùng lá số, dạng `birth` của bộ ghép (composer/compose.mjs): { day, month, year, hour, minute, gender, country?, tz?, asRecorded? }. */
export function birthChoComposer(r, hour, minute = 0, chienLuoc) {
  const c = chartInput(r, hour, minute, chienLuoc);
  const b = { year: c.y, month: c.m, day: c.d, hour, minute, gender: c.gender };
  if (c.asRecorded) return { ...b, asRecorded: true };
  return c.tz ? { ...b, country: c.country, tz: c.tz } : { ...b, country: c.country };
}

/**
 * Engine cho `xacDinhGio` / `gioUoc` (hai hàm đó cứng `asRecorded: true`): với người mà quy ước KHÔNG phải asRecorded,
 * bọc `computeChart` bỏ cờ và chèn nơi sinh — 12 lá số ứng viên đi cùng đường với lá số hiển thị. Ngược lại trả engine nguyên.
 */
export function engineTheoQuyUoc(engine, r, chienLuoc) {
  const n = noiTheo(r, chonChienLuoc(chienLuoc));
  if (!n) return engine;
  return {
    ...engine,
    computeChart: (inp) => engine.computeChart({ ...inp, asRecorded: false, ...n }),
  };
}
