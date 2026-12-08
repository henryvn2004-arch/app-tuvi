// composer/ — bộ ghép luận giải Tử Vi rule-based, tách module để chuyển sang repo khác.
//
//   import { loadEngine, compose, lint } from './composer/index.mjs';
//   const engine = loadEngine(rootOrFiles);                 // engine.mjs
//   const kq = compose(birth, { library, namXem, engine, locale? }); // compose.mjs → { meta, chapters, report }; locale mặc định 'vi'
//   const loi = lint(library);                              // lint.mjs   → { loi, so_khoi, so_chuoi }
//   const loiL = lintLocale(libLocale, libVi, 'en');        // lint.mjs   → { loi, so_chuoi, so_thieu, so_thua }
//   const { chon } = xacDinhGio(coreEngine, { ngay, gioiTinh, boc }); // xac-dinh-gio.mjs (engine-core, không phải loadEngine)
export { loadEngine } from './engine.mjs';
export { compose, dungMarkdown, giaiNoiSinh } from './compose.mjs';
export { lint, lintLocale, tuNoiDau, TU_NOI } from './lint.mjs';
export { dungTen } from './thuat-ngu.mjs';
export { layBang, BANG_LOCALE, MA_LOCALE } from './locale/index.mjs';
export { NganSach, inThongKe } from './ngan-sach.mjs';
export { khungChuong, PHAN_LABELS, THU_TU_CUNG } from './chuong.mjs';
export { xacDinhGio, kiemBoc, gioDaiDien, CHI, LOAI_SU_KIEN, NGUONG } from './xac-dinh-gio.mjs';
