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
//   lint(library, { locale? }) → { loi: [{ vi_tri, thong_bao }], so_khoi, so_chuoi }
//
// CHẾ ĐỘ THEO LOCALE: `lintLocale(thuVienLocale, thuVienVi, locale)` — kiểm một thư viện đã dịch so với bản vi:
//   (a) placeholder {…} khớp bản vi (biến điền từ engine không được mất/đổi tên; đại từ {ban}… được phép bỏ vì
//       ja/zh/es lược chủ ngữ; biến thêm chỉ khi bảng locale định nghĩa, ví dụ {ban_sh});
//   (b) không sót chữ Việt có dấu trong bản locale ≠ vi (trừ `choPhep`);
//   (c) không chuỗi rỗng; cùng cấu trúc/số biến thể với bản vi; trường enum (cuc, loai, pv, giai_doan…) giữ nguyên;
//   (d) lint vị trí như bản vi nhưng với từ nối của locale.
// Trường `can_cu`, `khoa`, `chu_de` (không render) và `_meta` không xét.
// ============================================================
import { layBang } from './locale/index.mjs';

/** Từ nối mở câu (tiếng Việt) — giả định có câu đứng trước. Bản các locale khác: composer/locale/<mã>.mjs `tuNoi`. */
export const TU_NOI = layBang('vi').tuNoi;
const RE_NOI = new Map();
function reNoi(locale) {
  if (!RE_NOI.has(locale)) {
    const b = layBang(locale);
    RE_NOI.set(
      locale,
      b.tuNoi.length
        ? new RegExp(`^(?:${b.tuNoi.join('|')})${b.tuNoiBien ? '(?![\\p{L}])' : ''}`, 'iu')
        : null,
    );
  }
  return RE_NOI.get(locale);
}

/** Từ nối đầu câu của một chuỗi, hoặc null. Bỏ ký tự định dạng ở đầu (**, *, ", ( …). */
export function tuNoiDau(s, locale = 'vi') {
  const t = String(s)
    .replace(/^[\s*_"“'(\[→>-]+/u, '')
    .normalize('NFC');
  const m = t.match(reNoi(locale) || /(?!)/u);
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

export function lint(library, { locale = 'vi' } = {}) {
  const loi = [];
  let soChuoi = 0;
  let soKhoi = 0;
  const them = (vi_tri, thong_bao) => loi.push({ vi_tri, thong_bao });

  // Duyệt một giá trị văn: chuỗi | mảng | object { thieu_nien…, mac_dinh, tot/trung/yeu…, co_dv… }.
  function chuoiCua(v, duongDan, cb) {
    if (typeof v === 'string') return cb(v, duongDan);
    if (Array.isArray(v)) return v.forEach((x, i) => chuoiCua(x, `${duongDan}[${i}]`, cb));
    if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) if (!BO_QUA.has(k)) chuoiCua(x, `${duongDan}.${k}`, cb);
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
          const tn = tuNoiDau(s, locale);
          if (!tn) return;
          if (laDau)
            return them(viTri, `${dd}: bản đứng ĐẦU lại mở bằng từ nối "${tn}" — "${s.slice(0, 50)}…"`);
          if (mien) return;
          if (luonDau)
            return them(
              viTri,
              `${dd}: chỗ này luôn đứng đầu nhưng mở bằng từ nối "${tn}" — "${s.slice(0, 50)}…"`,
            );
          if (b[f + '_dau'] == null)
            them(
              viTri,
              `${dd}: mở bằng từ nối "${tn}" (giả định có khối trước) mà khối không có bản đứng đầu "${f}_dau" — "${s.slice(0, 50)}…"`,
            );
        });
      }
      // Khối nền phải đủ 3 giọng câu mở: bộ ghép chọn giọng theo xu hướng cả cung của TỪNG lá, giọng nào thiếu
      // thì lá rơi vào đó mất câu mở mà không báo (36 khối bản đầu từng thiếu → 72/2.500 lá mất câu mở).
      if (nhom === 'nen')
        for (const g of ['tot', 'trung', 'yeu'])
          if (!Array.isArray(b.mo?.[g]) || !b.mo[g].some((s) => typeof s === 'string' && s.trim()))
            them(viTri, `mo.${g}: thiếu giọng câu mở "${g}" — lá rơi vào giọng này sẽ mất câu mở`);
      // Ô thời điểm có nhắc "đáy" ({day_…}) phải có bản `co_dv_mot`: khi chỉ một đại vận chạm cung thì không có đáy
      // để điền, thiếu bản này là in trơ "{day_tuoi}" ra báo cáo (Tài Bạch|Thiên Phủ+Vũ Khúc|Tý từng lọt).
      if (nhom === 'nen')
        (b.o || []).forEach((o, i) => {
          if (o && typeof o === 'object' && /\{day_/.test(String(o.co_dv)) && !o.co_dv_mot)
            them(viTri, `o[${i}].co_dv có {day_…} mà thiếu co_dv_mot — lá chỉ có một đại vận sẽ in trơ biến`);
        });
    }
  }
  return { loi, so_khoi: soKhoi, so_chuoi: soChuoi };
}

// ── Lint theo locale ──────────────────────────────────────────
const KHONG_XET = new Set(['can_cu', 'khoa', 'chu_de']);
// Giá trị enum bộ ghép so khớp trực tiếp (hoặc engine đọc): bản dịch phải GIỮ NGUYÊN.
const GIU_NGUYEN = new Set([
  'cuc',
  'loai',
  'pv',
  'giai_doan',
  'giai_doan_y_dv',
  'thoi_diem',
  'doManh',
  'sao',
]);
const DAI_TU = new Set(['ban', 'Ban', 'ban_doi', 'Ban_doi']); // được phép lược (ja/zh/es bỏ chủ ngữ)
// Chữ chỉ tiếng Việt có (không tính á é í ó ú ñ ü của es, nên không báo nhầm bản es).
const CHU_VIET = /[ăâđêôơưàảãạằắẳẵặầấẩẫậèẻẽẹềếểễệìỉĩịòỏõọồốổỗộờớởỡợùủũụừứửữựỳỷỹỵ]/iu;
const RE_BIEN = /\{(\w+)\}/g;

const bienCua = (t) => [...String(t).matchAll(RE_BIEN)].map((m) => m[1]);
const giongNhau = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kieu = (x) => (Array.isArray(x) ? 'mảng' : x === null ? 'null' : typeof x);

/**
 * Lint một thư viện đã dịch (`lib`) so với bản vi (`vi`).
 * @param opts.choPhep  mảng từ tiếng Việt được phép còn trong bản dịch (vd tên riêng giữ nguyên)
 * @param opts.nghiemNgat  true = số lần xuất hiện của mỗi {biến} và số biến thể của mỗi mảng cũng phải bằng bản vi
 * @param opts.baoThieu  true = khoá có ở vi mà thiếu ở locale tính là lỗi (mặc định chỉ đếm vào `so_thieu`)
 * @returns { loi, so_chuoi, so_thieu, so_thua }
 */
export function lintLocale(lib, vi, locale, opts = {}) {
  if (locale === 'vi') throw new Error('lintLocale: dùng lint() cho vi');
  const B = layBang(locale);
  const phu = new Set(Object.keys(B.vars.nam).filter((k) => !(k in layBang('vi').vars.nam)));
  const choPhep = (opts.choPhep || []).filter(Boolean);
  const loi = [];
  let soChuoi = 0;
  let soThieu = 0;
  let soThua = 0;
  const them = (vi_tri, thong_bao) => loi.push({ vi_tri, thong_bao });
  const cat = (s) => (s.length > 60 ? s.slice(0, 60) + '…' : s);

  function chuoi(viS, locS, duongDan) {
    soChuoi++;
    if (!locS.trim()) return them(duongDan, 'chuỗi rỗng');
    const bVi = bienCua(viS);
    const bLoc = bienCua(locS);
    const loc = new Set(bLoc);
    for (const k of new Set(bVi))
      if (!loc.has(k) && !DAI_TU.has(k)) them(duongDan, `mất biến {${k}} so với bản vi — "${cat(locS)}"`);
    const coVi = new Set(bVi);
    for (const k of loc)
      if (!coVi.has(k) && !DAI_TU.has(k) && !phu.has(k))
        them(duongDan, `biến {${k}} không có ở bản vi (và không phải biến thêm của locale) — "${cat(locS)}"`);
    if (opts.nghiemNgat) {
      const dem = (a) => a.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
      const dv = dem(bVi);
      const dl = dem(bLoc);
      for (const k of dv.keys())
        if (!DAI_TU.has(k) && dl.has(k) && dl.get(k) !== dv.get(k))
          them(duongDan, `biến {${k}} xuất hiện ${dl.get(k)} lần, bản vi ${dv.get(k)} lần`);
    }
    if (locS.replace(RE_BIEN, '').match(/[{}]/)) them(duongDan, `dấu ngoặc nhọn lạc — "${cat(locS)}"`);
    rangVi(locS, duongDan);
  }
  function rangVi(t, duongDan) {
    let x = String(t).normalize('NFC');
    for (const w of choPhep) x = x.split(w).join(' ');
    const m = x.match(CHU_VIET);
    if (m) {
      const i = x.search(CHU_VIET);
      them(duongDan, `sót chữ Việt có dấu "…${x.slice(Math.max(0, i - 15), i + 20)}…"`);
    }
  }

  function so(viN, locN, duongDan, khoa) {
    if (khoa && GIU_NGUYEN.has(khoa)) {
      if (!giongNhau(viN, locN)) them(duongDan, `trường enum "${khoa}" phải giữ nguyên bản vi`);
      return;
    }
    if (typeof viN === 'string' && typeof locN === 'string') return chuoi(viN, locN, duongDan);
    if (Array.isArray(viN) && Array.isArray(locN)) {
      if (!locN.length) return them(duongDan, 'mảng rỗng');
      // Số biến thể có thể khác vi (người dịch gộp/bỏ); chỉ `nghiemNgat` mới đòi bằng nhau. Mỗi biến thể được so với
      // biến thể vi cùng chỉ số (phần dư so với biến thể cuối của vi).
      if (viN.length !== locN.length && opts.nghiemNgat)
        them(duongDan, `số biến thể ${locN.length} ≠ bản vi ${viN.length}`);
      return locN.forEach((x, i) => so(viN[Math.min(i, viN.length - 1)], x, `${duongDan}[${i}]`));
    }
    if (
      viN &&
      locN &&
      typeof viN === 'object' &&
      typeof locN === 'object' &&
      !Array.isArray(viN) &&
      !Array.isArray(locN)
    ) {
      for (const k of Object.keys(viN))
        if (!(k in locN) && !KHONG_XET.has(k))
          (soThieu++, opts.baoThieu && them(`${duongDan}.${k}`, 'thiếu so với bản vi'));
      for (const [k, x] of Object.entries(locN)) {
        if (KHONG_XET.has(k)) continue;
        if (!(k in viN)) {
          soThua++;
          them(`${duongDan}.${k}`, 'khoá thừa, không có ở bản vi');
          continue;
        }
        so(viN[k], x, duongDan ? `${duongDan}.${k}` : k, k);
      }
      return;
    }
    if (!giongNhau(viN, locN)) them(duongDan, `kiểu/giá trị khác bản vi (${kieu(locN)} so với ${kieu(viN)})`);
  }

  // Nhóm top-level: so song song với vi. `_ngan_sach`: khoá cụm đã dịch ⇒ chỉ rà chữ Việt; `_meta`: bỏ.
  for (const [nhom, v] of Object.entries(lib)) {
    if (nhom === '_meta') continue;
    if (nhom === '_ngan_sach') {
      const rong = (x, dd) => {
        if (typeof x === 'string') rangVi(x, dd);
        else if (Array.isArray(x)) x.forEach((y, i) => rong(y, `${dd}[${i}]`));
        else if (x && typeof x === 'object')
          for (const [k, y] of Object.entries(x)) {
            if (k.startsWith('_')) continue;
            rangVi(k, `${dd}.${k}`);
            rong(y, `${dd}.${k}`);
          }
      };
      rong(v, nhom);
      continue;
    }
    if (!(nhom in vi)) {
      soThua++;
      them(nhom, 'nhóm thừa, không có ở bản vi');
      continue;
    }
    so(vi[nhom], v, nhom, nhom === 'meta_cach_engine' ? 'sao' : null);
  }
  for (const nhom of Object.keys(vi))
    if (!(nhom in lib) && !nhom.startsWith('_'))
      (soThieu++, opts.baoThieu && them(nhom, 'thiếu nhóm so với bản vi'));

  for (const l of lint(lib, { locale }).loi) loi.push(l);
  return { loi, so_chuoi: soChuoi, so_thieu: soThieu, so_thua: soThua };
}
