#!/usr/bin/env node
/**
 * BỘ DÒ: bản vendor bộ ghép luận giải (lib/composer, nguồn DUY NHẤT là repo hororacle) còn NGUYÊN VĂN, và lớp bọc
 * của app-tuvi còn khớp khuôn nạp engine của upstream.
 *
 * VÌ SAO: (1) sửa tay file vendor là phân nhánh khỏi hororacle mà không ai biết — nên sha256 từng file phải khớp
 * `lib/composer/SOURCE.json` (do scripts/sync-composer.mjs ghi); (2) 3 chỗ vá cũ đã chuyển thành lớp bọc
 * `lib/composer/engine.ts` (che `Pchip`) + `index.ts` (dựng văn bản lá số) — lớp bọc chỉ đúng khi khuôn
 * `return{…}` nạp engine của upstream không đổi; (3) JSON 6,4 MB phải nằm trong gói hàm serverless, thiếu là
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

// 1b) lớp bọc còn khớp khuôn upstream
const eng = read('lib/composer/engine.ts');
const ret = /ENGINE_RETURN =\s*'([^']+)'/.exec(eng);
if (!ret) bad('engine.ts: không tìm thấy ENGINE_RETURN');
else if (!read('lib/composer/vendor/lib/engine-core.mjs').includes(ret[1])) {
  bad(
    'engine-core.mjs của upstream ĐỔI khuôn `return{…}` nạp engine — soát rồi cập nhật ENGINE_RETURN trong lib/composer/engine.ts'
  );
}
if (!/'window',\s*'globalThis',\s*'Pchip'/.test(eng)) bad('engine.ts: mất tham số che Pchip');
if (!/\)\(\s*win,\s*win,\s*undefined,?\s*\)/.test(eng))
  bad('engine.ts: không truyền Pchip = undefined');

// 2) dữ liệu + đóng gói serverless
for (const f of [
  'lib/composer/data/vi/thu-vien.json',
  'lib/composer/data/sources/cach_cuc_all.json',
]) {
  if (!fs.existsSync(path.join(R, f)) || fs.statSync(path.join(R, f)).size < 100_000)
    bad(`${f}: thiếu hoặc quá nhỏ`);
}
const m = /'\/api\/lasotuvi':\s*\[([\s\S]*?)\]/.exec(read('next.config.mjs'));
if (!m) {
  bad(
    "next.config.mjs: thiếu outputFileTracingIncludes['/api/lasotuvi'] — JSON 6,4 MB không vào hàm serverless ⇒ composer chết ⇒ rơi LLM IM LẶNG"
  );
} else {
  for (const need of [
    'lib/composer/data/**',
    'public/tuvi-ansao-engine.js',
    'public/tuvi-laso-format.js',
    'public/tools-shared/pchip.js',
    'public/tools-shared/vn-timezone.js',
    'public/tools-shared/noi-sinh.js',
    'public/tools-shared/am-duong.js',
  ]) {
    if (!m[1].includes(need)) bad(`next.config.mjs '/api/lasotuvi' thiếu ${need}`);
  }
}

if (fail) {
  console.error(`\ncheck:composer — ${fail} lỗi`);
  process.exit(1);
}
console.log(
  '✓ check:composer — vendor khớp SOURCE.json (sha256), lớp bọc khớp khuôn upstream, đóng gói đủ'
);
