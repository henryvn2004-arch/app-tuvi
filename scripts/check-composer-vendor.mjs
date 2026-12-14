#!/usr/bin/env node
/**
 * BỘ DÒ: bản vendor bộ ghép luận giải (lib/composer, nguồn DUY NHẤT là repo hororacle) còn NGUYÊN VĂN, và lớp bọc
 * của app-tuvi còn khớp khuôn nạp engine của upstream.
 *
 * VÌ SAO: (1) sửa tay file vendor là phân nhánh khỏi hororacle mà không ai biết — nên sha256 từng file phải khớp
 * `lib/composer/SOURCE.json` (do scripts/sync-composer.mjs ghi); (2) lớp bọc `engine.ts`/`index.ts` dựa vào 3 thứ upstream đã nhận (hororacle#95): `createEngine(bảng)`,
 * che `Pchip`, `report.laso_text` — mất một trong ba là cổng khớp lá số hỏng hoặc phụ thuộc trạng thái; (3) JSON 6,4 MB phải nằm trong gói hàm serverless, thiếu là
 * composer chết ⇒ rơi LLM IM LẶNG. Tính XÁC ĐỊNH (không phụ thuộc `globalThis.Pchip`) do
 * tests/unit/composer.spec.ts dò bằng chạy thật.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const R = process.cwd();
let fail = 0;
const bad = (m) => {
  console.error('✗ ' + m);
  fail++;
};
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');

// 1) sha256 từng file vendor khớp SOURCE.json (đọc nguyên byte, không chuẩn hoá xuống dòng)
let src = null;
try {
  src = JSON.parse(read('lib/composer/SOURCE.json'));
} catch {
  bad('lib/composer/SOURCE.json thiếu hoặc hỏng — chạy node scripts/sync-composer.mjs');
}
if (src) {
  if (!/^[0-9a-f]{40}$/.test(src.commit || '')) bad('SOURCE.json: commit không phải sha đầy đủ');
  const names = Object.keys(src.files || {});
  if (names.length < 20) bad(`SOURCE.json chỉ khai ${names.length} file`);
  for (const dest of names) {
    const f = path.join(R, 'lib/composer', dest);
    if (!fs.existsSync(f)) {
      bad(`lib/composer/${dest}: thiếu file`);
      continue;
    }
    const sha = createHash('sha256').update(fs.readFileSync(f)).digest('hex');
    if (sha !== src.files[dest].sha256) {
      bad(
        `lib/composer/${dest}: sha256 LỆCH SOURCE.json — file vendor bị sửa tay. Sửa ở hororacle rồi chạy sync-composer.mjs`
      );
    }
  }
}

// 1b) upstream còn giữ 3 thứ lớp bọc dựa vào: createEngine(bảng file), che Pchip, report.laso_text
const core = read('lib/composer/vendor/lib/engine-core.mjs');
if (!/typeof src === 'string' \? join\(src, f\) : src\[f\]/.test(core))
  bad('engine-core.mjs: createEngine không còn nhận bảng {tên file → đường dẫn}');
if (!/'window',\s*'globalThis',\s*'Pchip'/.test(core))
  bad('engine-core.mjs: upstream không còn che Pchip ⇒ lá số phụ thuộc globalThis.Pchip');
if (!read('lib/composer/vendor/composer/compose.mjs').includes('laso_text'))
  bad('compose.mjs: report.laso_text biến mất — cổng khớp lá số mất nguồn');
if (!/createEngine\(ENGINE_FILES\)/.test(read('lib/composer/engine.ts')))
  bad('engine.ts: không còn gọi createEngine(ENGINE_FILES)');

// 2) dữ liệu + đóng gói serverless
for (const f of [
  'lib/composer/data/vi/thu-vien.json',
  'lib/composer/data/sources/cach_cuc_all.json',
]) {
  if (!fs.existsSync(path.join(R, f)) || fs.statSync(path.join(R, f)).size < 100_000)
    bad(`${f}: thiếu hoặc quá nhỏ`);
}
const nc = read('next.config.mjs');
// Mọi route gọi composer đều phải đóng dữ liệu + engine vào hàm serverless (thiếu ⇒ composer chết IM LẶNG).
for (const route of [
  '/api/lasotuvi',
  '/api/luan-giai-tuvi',
  '/api/luan-giai-tuvi/pdf',
  '/api/luan-giai-tuvi/email-pdf',
]) {
  const m = new RegExp(`'${route.replace(/\//g, '\\/')}':\\s*\\[([\\s\\S]*?)\\]`).exec(nc);
  if (!m) {
    bad(
      `next.config.mjs: thiếu outputFileTracingIncludes['${route}'] — JSON 6,4 MB không vào hàm serverless ⇒ composer chết (lasotuvi: rơi LLM IM LẶNG · luan-giai-tuvi: không dựng được bản luận)`
    );
    continue;
  }
  for (const need of [
    'lib/composer/data/**',
    'public/tuvi-ansao-engine.js',
    'public/tuvi-laso-format.js',
    'public/tools-shared/pchip.js',
    'public/tools-shared/vn-timezone.js',
    'public/tools-shared/noi-sinh.js',
    'public/tools-shared/am-duong.js',
  ]) {
    if (!m[1].includes(need)) bad(`next.config.mjs '${route}' thiếu ${need}`);
  }
}

if (fail) {
  console.error(`\ncheck:composer — ${fail} lỗi`);
  process.exit(1);
}
console.log(
  '✓ check:composer — vendor khớp SOURCE.json (sha256), lớp bọc khớp khuôn upstream, đóng gói đủ'
);
