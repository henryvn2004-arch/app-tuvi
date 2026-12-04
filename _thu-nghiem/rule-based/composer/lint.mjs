// ============================================================
// composer/lint.mjs — LINT THƯ VIỆN: bắt khối PHỤ THUỘC VỊ TRÍ.
//
// Luật 1 của bộ ghép: mỗi khối chỉ biết khoá của nó, không biết khối nào đứng trước. Một khối
// mở bằng từ nối giả định có khối đứng trước ("Thêm…", "Ngoài ra…", "Cũng…", "Còn…", "Mặt khác…",
// "Bên cạnh đó…", "Có điều…", "Nhưng…") sẽ hỏng khi nó phải đứng ĐẦU cung — lỗi này chỉ lộ khi
// đổi lá số (xem bao-cao.md v3, nhận xét 4).
//
// Cơ chế sửa (không chỉ lint): mỗi trường văn `<f>` có thể kèm `<f>_dau` — câu mở dùng khi khối
// đứng ĐẦU. Bộ ghép (compose.mjs, `vanVT`) chọn `<f>_dau` khi khối là khối động đầu tiên của
// cung/đại vận/năm, còn lại dùng `<f>`. Lint đòi:
//   (1) trường mở bằng từ nối ⇒ phải có `<f>_dau`;
//   (2) `<f>_dau` KHÔNG được mở bằng từ nối;
//   (3) khối `phụ thuộc vị trí` ở nhóm "đầu luôn" (câu mở nền, ô câu hỏi, phán quyết, khối
//       `cung|…` của đại vận) không được mở bằng từ nối, vì không có "khối trước" để nối.
// Nhóm luôn đứng SAU một khối khác theo cấu trúc (hook, noi, tong_quan, mệnh đề `lat`/`lat_ngan`
// trong khối cách cục) được miễn.
//
//   lint(library) → { loi: [{ vi_tri, thong_bao }], so_khoi, so_chuoi }
// ============================================================

/** Từ nối mở câu — giả định có câu đứng trước. */
export const TU_NOI = [
  'thêm',
  'ngoài ra',
  'cũng',
  'còn',
  'mặt khác',
  'bên cạnh đó',
  'đồng thời',
  'hơn nữa',
  'lại',
  'và',
  'với lại',
  'nữa',
  'tiếp theo',
  'kế đến',
  'sau đó',
  'ngược lại',
  'trái lại',
  'tuy nhiên',
  'tuy vậy',
  'nhưng',
  'song',
  'có điều',
  'mặt kia',
  'chỉ có một chỗ',
  'vì vậy',
  'do đó',
  'thế nên',
  'cho nên',
  'như vậy',
  'bởi vậy',
  'chính vì',
  'vậy thì',
  'vậy',
];
const RE_NOI = new RegExp(`^(?:${TU_NOI.join('|')})(?![\\p{L}])`, 'iu');

/** Từ nối đầu câu của một chuỗi, hoặc null. Bỏ ký tự định dạng ở đầu (**, *, ", ( …). */
export function tuNoiDau(s) {
  const t = String(s)
    .replace(/^[\s*_"“'(\[→>-]+/u, '')
    .normalize('NFC');
  const m = t.match(RE_NOI);
  return m ? m[0] : null;
}

// Nhóm miễn: luôn đứng sau một khối khác theo cấu trúc, không có "trường hợp đứng đầu".
const NHOM_MIEN = new Set(['noi', 'hook', 'tong_quan']);
// Khoá không phải văn mở câu.
const BO_QUA = new Set([
  'khoa',
  'can_cu',
  'chu_de',
  'y_chinh',
  'cuc',
  'loai',
  'giai_doan',
  'giai_doan_y_dv',
  'lat',
  'lat_ngan',
  'thoi_diem',
  'doManh',
  'pv',
  'sao',
]);
// Trường mà chỗ đứng LUÔN là đầu (có nhãn/ tiêu đề đứng trước, không có khối văn trước).
const DAU_LUON = new Set([
  'mo',
  'o',
  'co_cach',
  'khong_cach',
  'co_dv',
  'co_dv_thap',
  'co_dv_cao',
  'co_dv_mot',
  'khong_dv',
]);

export function lint(library) {
  const loi = [];
  let soChuoi = 0;
  let soKhoi = 0;
  const them = (vi_tri, thong_bao) => loi.push({ vi_tri, thong_bao });

  // Duyệt một giá trị văn: chuỗi | mảng | object { thieu_nien…, mac_dinh, tot/trung/yeu…, co_dv… }.
  function chuoiCua(v, duongDan, cb) {
    if (typeof v === 'string') return cb(v, duongDan);
    if (Array.isArray(v)) return v.forEach((x, i) => chuoiCua(x, `${duongDan}[${i}]`, cb));
    if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v))
        if (!BO_QUA.has(k)) chuoiCua(x, `${duongDan}.${k}`, cb);
  }

  for (const [nhom, khoi] of Object.entries(library)) {
    if (nhom.startsWith('_') || nhom === 'cau_hoi' || nhom === 'meta_cach_engine') continue;
    if (!khoi || typeof khoi !== 'object') continue;
    for (const [khoa, b] of Object.entries(khoi)) {
      if (!b || typeof b !== 'object') continue;
      soKhoi++;
      const viTri = `${nhom} :: ${khoa}`;
      const mien = NHOM_MIEN.has(nhom);
      for (const [f, v] of Object.entries(b)) {
        if (BO_QUA.has(f) || f.startsWith('_')) continue;
        const laDau = f.endsWith('_dau');
        const goc = laDau ? f.slice(0, -4) : f;
        const luonDau = DAU_LUON.has(goc) || (nhom === 'dai_van' && khoa.startsWith('cung|'));
        chuoiCua(v, f, (s, dd) => {
          soChuoi++;
          const tn = tuNoiDau(s);
          if (!tn) return;
          if (laDau)
            return them(
              viTri,
              `${dd}: bản đứng ĐẦU lại mở bằng từ nối "${tn}" — "${s.slice(0, 50)}…"`
            );
          if (mien) return;
          if (luonDau)
            return them(
              viTri,
              `${dd}: chỗ này luôn đứng đầu nhưng mở bằng từ nối "${tn}" — "${s.slice(0, 50)}…"`
            );
          if (b[f + '_dau'] == null)
            them(
              viTri,
              `${dd}: mở bằng từ nối "${tn}" (giả định có khối trước) mà khối không có bản đứng đầu "${f}_dau" — "${s.slice(0, 50)}…"`
            );
        });
      }
    }
  }
  return { loi, so_khoi: soKhoi, so_chuoi: soChuoi };
}
