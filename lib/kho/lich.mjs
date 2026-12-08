// lib/kho/lich.mjs — QUY ƯỚC LỊCH của thư viện người nổi tiếng: MỘT nguồn cho lá số vẽ, bước chọn giờ (xacDinhGio) và 23 chương
// luận (docs/luat/thu-vien-nguoi-noi-tieng.md §4). Quy ước là một CHIẾN LƯỢC thay được — Henry CHƯA chốt (2026-12-08):
//
//   'muoi-nuoc'  (MẶC ĐỊNH, giữ bản #1336): nước ∈ `NoiSinh.LICH_THEO_NUOC` ≠ VN (CN TW HK MO SG MY TH ID → cn, KR → kr,
//                JP → jp) ⇒ `quyDoi` đầy đủ; MỌI nước khác ⇒ `asRecorded` (giờ như ghi, lịch vn) y hệt hororacle.
//                Nước nhận ra theo TÊN nước (celeb_births.country).
//   'as-recorded': mọi người `asRecorded` — đúng hororacle từng byte.
//   'tz-off'     : chỉ huy hororacle (2026-12-08): nguồn múi giờ DUY NHẤT là `celeb_births.birth_tz_off` (phút, dương = đông UTC,
//                từ ADB). `celeb_births.country` là QUỐC TỊCH chứ không phải nơi sinh (Angelina Jolie = Campuchia) và múi IANA theo
//                vùng sai cục bộ (Clinton: ADB → Hợi, America/Chicago → Tuất) ⇒ KHÔNG dùng country/IANA/quyDoi.
//                Chỉ Rodden AA/A có `birth_time` + `birth_tz_off` dùng giờ ghi nhận: đổi sang giờ VN rồi đưa engine như `asRecorded`
//                (NGÀY an sao = ngày VN, có thể lùi/tiến 1 ngày). B/C/DD/XX và người không giờ: như estimated (`asRecorded`,
//                canh do engine chọn).
//
// Đổi quy ước = đổi `CHIEN_LUOC_MAC_DINH` ở ĐÂY (hoặc truyền tham số), không nơi nào khác. Ai cần "lá số của người này lúc giờ h" PHẢI đi
// qua `chartInput` / `birthChoComposer` / `engineTheoQuyUoc`; `check:kho` cấm `asRecorded` ở nơi khác trong lib/kho.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const req = createRequire(join(process.cwd(), 'package.json'));
const NoiSinh = req('./public/tools-shared/noi-sinh.js');
const VnTimezone = req('./public/tools-shared/vn-timezone.js');

export const CHIEN_LUOC = ['muoi-nuoc', 'as-recorded', 'tz-off'];
export const CHIEN_LUOC_MAC_DINH = 'muoi-nuoc';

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

// ── 'tz-off' ──────────────────────────────────────────────────────────────────
/** Giờ sinh ghi nhận dùng được? Rodden AA/A + có `birth_time` + `birth_tz_off` (phút). B/C/DD/XX: KHÔNG. */
export const dungGioGhiNhan = (r) =>
  !!r.birth_time &&
  ['AA', 'A'].includes(String(r.rodden ?? '').toUpperCase()) &&
  Number.isFinite(r.birth_tz_off);

/**
 * Giờ ghi nhận → ngày + giờ VN: utc = ghi nhận − birth_tz_off; giờ VN = utc + offset lịch sử VN của ngày đó
 * (`VnTimezone.getVnUtcOffset`, phút). Trả { y, m, d, hour, minute } — NGÀY có thể lùi/tiến 1 ngày.
 */
export function gioVnTuTzOff(r) {
  const [Y, M, D] = r.birth_date.split('-').map(Number);
  const [H, MI] = r.birth_time.split(':').map(Number);
  const utc = Date.UTC(Y, M - 1, D, H, MI) - r.birth_tz_off * 60000;
  const u = new Date(utc + 7 * 3600000); // ngày VN xấp xỉ để tra bảng múi VN lịch sử (như NoiSinh.quyDoi)
  const off = VnTimezone.getVnUtcOffset(u.getUTCDate(), u.getUTCMonth() + 1, u.getUTCFullYear());
  const c = new Date(utc + off * 60000);
  return {
    y: c.getUTCFullYear(),
    m: c.getUTCMonth() + 1,
    d: c.getUTCDate(),
    hour: c.getUTCHours(),
    minute: c.getUTCMinutes(),
  };
}

/** Phần "nơi sinh" của tham số engine theo chiến lược 'muoi-nuoc', hoặc null ⇒ asRecorded. */
function noiTheo(r, cl) {
  if (cl !== 'muoi-nuoc') return null;
  const ma = maLichNuoc(r.country);
  return ma ? { country: ma } : null;
}

/** Lịch ('vn' | 'cn' | 'kr' | 'jp') mà người này được lập theo quy ước. */
export function lichThuVien(r, chienLuoc) {
  const n = noiTheo(r, chonChienLuoc(chienLuoc));
  return n ? (NoiSinh.LICH_THEO_NUOC[n.country] ?? 'vn') : 'vn';
}

/**
 * Tham số cho `engine.computeChart` của lá số người này lúc giờ đồng hồ `hour`.
 * `r` = { birth_date: 'YYYY-MM-DD', gender, country?, birth_time?, birth_tz_off?, rodden? }.
 * Chiến lược 'tz-off' + người dùng được giờ ghi nhận: `hour`/`minute` truyền vào BỊ BỎ QUA (lấy từ birth_time + birth_tz_off).
 */
export function chartInput(r, hour, minute = 0, chienLuoc) {
  const cl = chonChienLuoc(chienLuoc);
  const gender = r.gender === 'nu' ? 'nu' : 'nam';
  if (cl === 'tz-off' && dungGioGhiNhan(r)) return { ...gioVnTuTzOff(r), gender, asRecorded: true };
  const [y, m, d] = r.birth_date.split('-').map(Number);
  const base = { y, m, d, hour, minute, gender };
  const n = noiTheo(r, cl);
  return n ? { ...base, ...n } : { ...base, asRecorded: true };
}

/** Cùng lá số, dạng `birth` của bộ ghép (composer/compose.mjs): { day, month, year, hour, minute, gender, country?, asRecorded? }. */
export function birthChoComposer(r, hour, minute = 0, chienLuoc) {
  const c = chartInput(r, hour, minute, chienLuoc);
  const b = { year: c.y, month: c.m, day: c.d, hour: c.hour, minute: c.minute, gender: c.gender };
  return c.asRecorded ? { ...b, asRecorded: true } : { ...b, country: c.country };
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
