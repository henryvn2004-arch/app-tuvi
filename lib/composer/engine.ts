// lib/composer/engine.ts
// ============================================================
// Dựng engine cho bộ ghép từ CHÍNH 6 file trong public/ của app-tuvi (một nguồn với các trang client).
// Từ hororacle@79094a1 upstream đã nhận sẵn: `createEngine(bảng {tên file → đường dẫn})` và che `Pchip`
// (tuvi-laso-format.js đọc `Pchip` như biến tự do; `lib/engine/laso.ts` làm `globalThis.Pchip` tồn tại trong cùng
// tiến trình ⇒ không che thì lá số có/không dòng "3 QUÃNG" tuỳ tiến trình). Nên file này chỉ còn khai bảng đường dẫn.
// ============================================================
import { join } from 'path';
import { createEngine } from './vendor/lib/engine-core.mjs';

const ROOT = process.cwd();
export const ENGINE_FILES: Record<string, string> = {
  'pchip.js': join(ROOT, 'public', 'tools-shared', 'pchip.js'),
  'tuvi-ansao-engine.js': join(ROOT, 'public', 'tuvi-ansao-engine.js'),
  'tuvi-laso-format.js': join(ROOT, 'public', 'tuvi-laso-format.js'),
  'vn-timezone.js': join(ROOT, 'public', 'tools-shared', 'vn-timezone.js'),
  'noi-sinh.js': join(ROOT, 'public', 'tools-shared', 'noi-sinh.js'),
  'am-duong.js': join(ROOT, 'public', 'tools-shared', 'am-duong.js'),
};

/** Engine đã nạp (kết quả `createEngine`) — truyền thẳng cho `loadEngine(base)` của upstream. */
export function buildEngineBase() {
  return createEngine(ENGINE_FILES);
}
