// lib/kho/lich.mjs — NGUỒN DUY NHẤT của "lá số của một người trong kho": lá số vẽ, bảng 12 giờ và 23 chương luận đều dựng từ
// MỘT bản ghi giờ an sao (`kho_ho_so`: nguon · ngay_an_sao · gio_vn · gio_idx), KHÔNG tự suy từ birth_date/birth_time/country.
//
// QUY ƯỚC (hororacle `docs/giao-app-tuvi.md`, Henry đã duyệt — thay mọi chiến lược "muoi-nuoc" / "tz-off" / "noi-sinh" trước đó):
//   1. Giờ ADB là giờ ĐỊA PHƯƠNG nơi sinh kèm `birth_tz_off`. Lá số an theo GIỜ VIỆT NAM LỊCH SỬ của cùng thời điểm; cả giờ lẫn NGÀY
//      có thể đổi (ngày an sao lùi/tiến 1 ngày). Hororacle đã đổi sẵn → cột `ngay_an_sao`, `gio_vn`, `gio_idx`.
//   2. Chỉ Rodden AA/A có giờ + `birth_tz_off` dùng giờ ghi nhận (`nguon = 'adb'`). B/C/DD/XX (kể cả khi ADB ghi giờ) và người không có
//      giờ dùng GIỜ ENGINE ĐOÁN (`nguon = 'doan'`): ngày an sao = birth_date, giờ = canh `gio_idx` (Tý → 0h, còn lại gio_idx*2).
//   3. `country` là QUỐC TỊCH, không phải nơi sinh — KHÔNG suy múi giờ/lịch từ nó.
//   4. Engine đọc đúng bản ghi như ghi (`asRecorded`: không đổi múi giờ lần hai, lịch vn) — vì múi giờ đã được đổi ở bước 1.
//   5. Khoá/cache theo `ngay_an_sao` (có thể lệch ±1 ngày so với birth_date). Hiển thị giờ sinh `adb` là giờ địa phương (`birth_time`),
//      kèm `gio_vn` khi nói về giờ an sao.
//
// Mọi chỗ cần lá số PHẢI đi qua `chartInput` / `birthChoComposer`; `check:kho` cấm `asRecorded` ở nơi khác trong lib/kho.

export class KhoThieuAnSao extends Error {}

/** Tầng trang theo nguồn giờ: chỉ `adb` (giờ ghi nhận) là /nghiem-chung; `doan` (kể cả B/C/DD/XX có giờ) là /xac-dinh-gio-sinh. */
export const mucCua = (a) => (a && a.nguon === 'adb' ? 'nghiem-chung' : 'xac-dinh-gio-sinh');

/** Ngày + giờ + phút đưa vào engine từ bản ghi giờ an sao. Ném KhoThieuAnSao khi bản ghi thiếu/sai. */
export function gioAnSao(a) {
  if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(String(a.ngay_an_sao ?? '')))
    throw new KhoThieuAnSao('thiếu ngay_an_sao');
  if (!Number.isInteger(a.gio_idx) || a.gio_idx < 0 || a.gio_idx > 11)
    throw new KhoThieuAnSao('thiếu/sai gio_idx');
  const [y, m, d] = a.ngay_an_sao.split('-').map(Number);
  if (a.nguon === 'adb') {
    const t = /^(\d{1,2}):(\d{2})$/.exec(String(a.gio_vn ?? ''));
    if (!t) throw new KhoThieuAnSao('dòng adb thiếu gio_vn');
    return { y, m, d, hour: Number(t[1]), minute: Number(t[2]) };
  }
  if (a.nguon !== 'doan') throw new KhoThieuAnSao(`nguon lạ: ${a.nguon}`);
  return { y, m, d, hour: a.gio_idx === 0 ? 0 : a.gio_idx * 2, minute: 0 };
}

/** Tham số cho `engine.computeChart`. `gender` = 'nam' | 'nu' (mặc định nam, như hororacle). */
export function chartInput(a, gender) {
  return { ...gioAnSao(a), gender: gender === 'nu' ? 'nu' : 'nam', asRecorded: true };
}

/** Cùng lá số, dạng `birth` của bộ ghép (composer/compose.mjs). */
export function birthChoComposer(a, gender) {
  const c = chartInput(a, gender);
  return {
    year: c.y,
    month: c.m,
    day: c.d,
    hour: c.hour,
    minute: c.minute,
    gender: c.gender,
    asRecorded: true,
  };
}

/** Bản ghi giờ an sao từ một hàng `kho_ho_so` (cột nguon, ngay_an_sao, gio_vn, gio_idx). Ném KhoThieuAnSao khi chưa nạp. */
export function anSaoTu(hoSo) {
  if (!hoSo || !hoSo.nguon || !hoSo.ngay_an_sao || hoSo.gio_idx == null)
    throw new KhoThieuAnSao('kho_ho_so chưa có giờ an sao');
  return {
    nguon: hoSo.nguon,
    ngay_an_sao: hoSo.ngay_an_sao,
    gio_vn: hoSo.gio_vn ?? null,
    gio_idx: hoSo.gio_idx,
  };
}
