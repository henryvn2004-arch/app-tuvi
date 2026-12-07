// lib/kho/lich.mjs — QUY ƯỚC LỊCH của thư viện người nổi tiếng: MỘT nguồn cho lá số vẽ, bước chọn giờ (xacDinhGio)
// và 23 chương luận (docs/luat/thu-vien-nguoi-noi-tieng.md §4). Henry chốt 2026-12-07: "lịch theo nơi sinh".
//
//   · nước ∈ `NoiSinh.LICH_THEO_NUOC` (≠ VN: CN TW HK MO SG MY TH ID → cn, KR → kr, JP → jp) ⇒ `NoiSinh.quyDoi` ĐẦY ĐỦ
//     (lịch của nơi đó + đổi giờ đồng hồ sang giờ CỦA LỊCH; TH/ID lùi +1h so với đồng hồ — bẫy đã ghi ở CLAUDE.md);
//   · MỌI nước khác (kể VN) ⇒ `asRecorded`: giờ như ghi, lịch vn — y hệt hororacle. TUYỆT ĐỐI không cho nước khác đi
//     `quyDoi`: nó đổi múi giờ sang giờ VN ⇒ đổi lá số của ~250k người Âu/Mỹ (không phải ý Henry).
// Múi giờ: nước nhiều múi (ID) lấy múi ĐẦU của `NoiSinh.NUOC` — celeb_births chỉ có tên nước, không có vùng.
//
// Ai cần "lá số của người này lúc giờ h" PHẢI đi qua đây; bộ dò `check:kholich` cấm `asRecorded` ở nơi khác trong lib/kho.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const req = createRequire(join(process.cwd(), 'package.json'));
const NoiSinh = req('./public/tools-shared/noi-sinh.js');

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

/** Lịch ('vn' | 'cn' | 'kr' | 'jp') của một nơi sinh theo quy ước thư viện. */
export const lichThuVien = (country) => {
  const ma = maLichNuoc(country);
  return ma ? NoiSinh.LICH_THEO_NUOC[ma] : 'vn';
};

/**
 * Tham số cho `engine.computeChart` của lá số người này lúc giờ đồng hồ `hour`.
 * `r` = { birth_date: 'YYYY-MM-DD', gender, country }.
 */
export function chartInput(r, hour, minute = 0) {
  const [y, m, d] = r.birth_date.split('-').map(Number);
  const gender = r.gender === 'nu' ? 'nu' : 'nam';
  const ma = maLichNuoc(r.country);
  return ma
    ? { y, m, d, hour, minute, gender, country: ma }
    : { y, m, d, hour, minute, gender, asRecorded: true };
}

/** Cùng lá số, dạng `birth` của bộ ghép (composer/compose.mjs): { day, month, year, hour, minute, gender, country?, asRecorded? }. */
export function birthChoComposer(r, hour, minute = 0) {
  const c = chartInput(r, hour, minute);
  const b = { year: c.y, month: c.m, day: c.d, hour, minute, gender: c.gender };
  return c.country ? { ...b, country: c.country } : { ...b, asRecorded: true };
}

/**
 * Engine cho `xacDinhGio` / `gioUoc`: hai hàm đó cứng `asRecorded: true`. Với nơi sinh có lịch riêng, bọc `computeChart`
 * để bỏ cờ và chèn `country` — 12 lá số ứng viên đi cùng đường với lá số hiển thị. Nước khác: trả engine nguyên.
 */
export function engineTheoNoiSinh(engine, country) {
  const ma = maLichNuoc(country);
  if (!ma) return engine;
  return {
    ...engine,
    computeChart: (inp) => engine.computeChart({ ...inp, asRecorded: false, country: ma }),
  };
}
