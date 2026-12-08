// ============================================================
// composer/engine.mjs — đưa engine cho bộ ghép. KHÔNG nạp engine lần hai: dùng chung bộ nạp
// `lib/engine-core.mjs` (đọc `vendor/engine/`), chỉ thêm dữ liệu riêng của composer.
//
// loadEngine(base?, { sourcesDir? })
//   • base = engine đã nạp (kết quả `createEngine`, ví dụ `getEngine()` của app) — dùng lại nguyên instance;
//   • base = chuỗi thư mục chứa 6 file engine — nạp qua `createEngine(dir)`;
//   • bỏ trống = `<cwd>/vendor/engine`.
// `cach_cuc_all.json` lấy từ `library/sources/` (sourcesDir mặc định `<cwd>/library/sources`).
// Trả về { E, VnTimezone, NoiSinh, cachCucAll, starNames } — hình dạng compose() cần.
// ============================================================
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createEngine } from '../lib/engine-core.mjs';

export function loadEngine(base, opts = {}) {
  const eng =
    base && typeof base === 'object' ? base : createEngine(base || join(process.cwd(), 'vendor', 'engine'));
  const dir = opts.sourcesDir || join(process.cwd(), 'library', 'sources');
  const cachCucAll = JSON.parse(readFileSync(join(dir, 'cach_cuc_all.json'), 'utf8'));
  return { E: eng.E, VnTimezone: eng.VnTimezone, NoiSinh: eng.NoiSinh, cachCucAll, starNames: eng.starNames };
}
