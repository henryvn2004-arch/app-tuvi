// lib/composer/engine.ts
// ============================================================
// Dựng engine cho bộ ghép từ CHÍNH 6 file trong public/ của app-tuvi — KHÔNG vá file vendor.
// (Trước đây 3 chỗ vá nằm TRONG bản chép; nay là lớp bọc này. `check:composer` đối chiếu `vendor/lib/engine-core.mjs`
//  của upstream với khuôn dưới đây — upstream đổi danh sách export hay cách nạp là bộ dò kêu.)
//
// Khác `createEngine` của upstream đúng MỘT điều có chủ đích: tham số `Pchip` (= undefined) CHE biến toàn cục.
// `tuvi-laso-format.js` đọc `Pchip` như biến TỰ DO; `lib/engine/laso.ts` nạp engine bằng `window = globalThis` nên làm
// `globalThis.Pchip` tồn tại trong cùng tiến trình ⇒ không che thì lá số của bộ ghép có/không dòng "3 QUÃNG TRONG ĐẠI VẬN"
// tuỳ tiến trình đã nạp gì (kết quả phụ thuộc trạng thái). Che đi = chạy đúng như lúc hororacle đã kiểm.
// ============================================================
import { readFileSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
export const ENGINE_FILES: Record<string, string> = {
  'pchip.js': join(ROOT, 'public', 'tools-shared', 'pchip.js'),
  'tuvi-ansao-engine.js': join(ROOT, 'public', 'tuvi-ansao-engine.js'),
  'tuvi-laso-format.js': join(ROOT, 'public', 'tuvi-laso-format.js'),
  'vn-timezone.js': join(ROOT, 'public', 'tools-shared', 'vn-timezone.js'),
  'noi-sinh.js': join(ROOT, 'public', 'tools-shared', 'noi-sinh.js'),
  'am-duong.js': join(ROOT, 'public', 'tools-shared', 'am-duong.js'),
};

/** Khuôn trả về của upstream `createEngine` — `check:composer` đòi chuỗi này còn nguyên trong vendor/lib/engine-core.mjs. */
export const ENGINE_RETURN =
  'return{convertDuongToAm,anSaoLaSo,formatLaSoV2:window.formatLaSoV2,danhGiaSaoLuu,matchVanHanData,STAR_DATA};';

type Rec = Record<string, unknown>;

function loadCjs(code: string, deps?: Record<string, unknown>): Rec {
  const mod: { exports: Rec } = { exports: {} };
  new Function('module', 'require', code)(mod, (id: string) => {
    const k = id.replace(/^\.\//, '');
    if (!deps || !deps[k]) throw new Error('composer/engine: unexpected require ' + id);
    return deps[k];
  });
  return mod.exports;
}

/** Hình dạng `loadEngine(base)` của upstream nhận: { E, VnTimezone, NoiSinh, starNames }. */
export function buildEngineBase(files: Record<string, string> = ENGINE_FILES) {
  const rd = (f: string) => readFileSync(files[f], 'utf8');
  const win = {
    location: { protocol: 'https:', hostname: 'tuviminhbao.com', host: 'tuviminhbao.com', port: '', href: 'https://tuviminhbao.com/', pathname: '/', search: '', hash: '' },
  };
  const E = new Function('window', 'globalThis', 'Pchip', rd('pchip.js') + '\n' + rd('tuvi-ansao-engine.js') + '\n' + rd('tuvi-laso-format.js') + '\n' + ENGINE_RETURN)(
    win,
    win,
    undefined,
  ) as Record<string, unknown> & { STAR_DATA: Record<string, unknown> };
  const VnTimezone = loadCjs(rd('vn-timezone.js'));
  const NoiSinh = loadCjs(rd('noi-sinh.js'), { 'vn-timezone.js': VnTimezone });
  return { E, VnTimezone, NoiSinh, starNames: Object.keys(E.STAR_DATA) };
}
