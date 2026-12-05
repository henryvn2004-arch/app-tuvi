// ============================================================
// composer/engine.mjs — nạp engine an sao NGUYÊN BẢN (cùng cách lib/engine/laso.ts).
//
// loadEngine(rootOrFiles)
//   • chuỗi  = thư mục gốc repo có `public/…` (đường dẫn của repo app-tuvi);
//   • object = nguồn đã đọc sẵn, để mang sang repo khác không cần giữ cấu trúc thư mục:
//       { pchip, engine, format, vnTimezone, noiSinh, cachCucAll }
//       (5 mục đầu là TEXT mã nguồn JS; `cachCucAll` là mảng đã parse hoặc chuỗi JSON).
// Trả về { E, VnTimezone, NoiSinh, cachCucAll, starNames }.
// ============================================================
import { readFileSync } from 'fs';
import { join } from 'path';

const FILES = {
  pchip: 'public/tools-shared/pchip.js',
  engine: 'public/tuvi-ansao-engine.js',
  format: 'public/tuvi-laso-format.js',
  vnTimezone: 'public/tools-shared/vn-timezone.js',
  noiSinh: 'public/tools-shared/noi-sinh.js',
  cachCucAll: 'public/cach_cuc_all.json',
};

function nguon(rootOrFiles) {
  if (rootOrFiles && typeof rootOrFiles === 'object') return rootOrFiles;
  const out = {};
  for (const [k, f] of Object.entries(FILES)) out[k] = readFileSync(join(rootOrFiles, f), 'utf8');
  return out;
}

/** Nạp một module CommonJS (UMD) kiểu `module.exports` từ text. */
function cjs(text) {
  const m = { exports: {} };
  new Function('module', text)(m);
  return m.exports;
}

export function loadEngine(rootOrFiles) {
  const src = nguon(rootOrFiles);
  // Engine vanilla đọc `window` + `location` — cùng giả lập với lib/engine/laso.ts.
  const g = globalThis;
  g.window = g;
  g.location = {
    protocol: 'https:',
    hostname: 'tuviminhbao.com',
    host: 'tuviminhbao.com',
    port: '',
    href: 'https://tuviminhbao.com/',
    pathname: '/',
    search: '',
    hash: '',
  };
  const code = [src.pchip, src.engine, src.format].join('\n');
  const E = new Function(
    'window',
    'globalThis',
    code +
      '\nreturn{convertDuongToAm,anSaoLaSo,formatLaSoV2:window.formatLaSoV2,danhGiaSaoLuu,matchVanHanData,STAR_DATA};'
  )(g, g);
  const VnTimezone = cjs(src.vnTimezone);
  // noi-sinh.js lấy `root.VnTimezone` (trình duyệt) hoặc `require('./vn-timezone.js')` (Node).
  // Ở đây nạp bằng new Function nên không có `require` tương đối — đặt sẵn lên global.
  g.VnTimezone = VnTimezone;
  const NoiSinh = cjs(src.noiSinh);
  const cachCucAll =
    typeof src.cachCucAll === 'string' ? JSON.parse(src.cachCucAll) : src.cachCucAll;
  process.removeAllListeners('warning');
  return { E, VnTimezone, NoiSinh, cachCucAll, starNames: Object.keys(E.STAR_DATA) };
}
