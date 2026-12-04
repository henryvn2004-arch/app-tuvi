// composer/ — bộ ghép luận giải Tử Vi rule-based, tách module để chuyển sang repo khác.
//
//   import { loadEngine, compose, lint } from './composer/index.mjs';
//   const engine = loadEngine(rootOrFiles);                 // engine.mjs
//   const kq = compose(birth, { library, namXem, engine }); // compose.mjs → { meta, chapters, report }
//   const loi = lint(library);                              // lint.mjs   → { loi, so_khoi, so_chuoi }
export { loadEngine } from './engine.mjs';
export { compose, dungMarkdown, giaiNoiSinh } from './compose.mjs';
export { lint, tuNoiDau, TU_NOI } from './lint.mjs';
export { NganSach, inThongKe } from './ngan-sach.mjs';
export { khungChuong, PHAN_LABELS, THU_TU_CUNG } from './chuong.mjs';
