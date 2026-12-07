#!/usr/bin/env node
/**
 * BỘ DÒ: bản vendor của bộ ghép luận giải (lib/composer, nguồn hororacle) còn đủ 3 chỗ vá + dữ liệu +
 * đóng gói serverless, và KẾT QUẢ KHÔNG PHỤ THUỘC trạng thái global.
 *
 * VÌ SAO: chép lại từ hororacle (sync) sẽ GHI ĐÈ các chỗ vá mà không ai kêu. Đáng sợ nhất là vá #3 (che `Pchip`):
 * mất nó thì lá số composer có/không dòng "3 QUÃNG" tuỳ tiến trình đã nạp lib/engine/laso.ts hay chưa ⇒ cổng khớp
 * lá số lúc qua lúc không, văn bản đổi theo trạng thái. Lỗi này im lặng hoàn toàn — nên dò bằng CHẠY THẬT hai trạng
 * thái (sạch / đã rò Pchip) chứ không chỉ grep.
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
const has = (p, needle, why) => {
  if (!read(p).includes(needle)) bad(`${p}: thiếu «${needle}» — ${why}`);
};

// 1) chỗ vá còn đó (grep -F, assert mốc CÓ TỒN TẠI)
has(
  'lib/composer/vendor/lib/engine-core.mjs',
  "typeof dir === 'string' ? join(dir, f) : dir[f]",
  'vá #1: bảng {tên file → đường dẫn}'
);
has('lib/composer/vendor/lib/engine-core.mjs', "'Pchip',", 'vá #3: che Pchip toàn cục');
has(
  'lib/composer/vendor/lib/engine-core.mjs',
  ')(win, win, undefined)',
  'vá #3: truyền Pchip = undefined'
);
has(
  'lib/composer/vendor/composer/compose.mjs',
  'laso_text: lasoText',
  'vá #2: report.laso_text cho cổng khớp lá số'
);
has('lib/composer/SOURCE.md', 'hororacle', 'ghi nguồn');

// 2) dữ liệu + đóng gói
for (const f of [
  'lib/composer/data/vi/thu-vien.json',
  'lib/composer/data/sources/cach_cuc_all.json',
]) {
  if (!fs.existsSync(path.join(R, f)) || fs.statSync(path.join(R, f)).size < 100_000)
    bad(`${f}: thiếu hoặc quá nhỏ`);
}
const nc = read('next.config.mjs');
// Mọi route gọi composer đều phải đóng dữ liệu + engine vào hàm serverless (thiếu ⇒ composer chết IM LẶNG).
for (const route of ['/api/lasotuvi', '/api/luan-giai-tuvi']) {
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

// 3) CHẠY THẬT: cùng đầu vào, trạng thái global sạch vs đã rò Pchip ⇒ phải ra cùng từng byte
if (!fail) {
  const { createEngine } = await import(path.join(R, 'lib/composer/vendor/lib/engine-core.mjs'));
  const { compose, loadEngine } = await import(
    path.join(R, 'lib/composer/vendor/composer/index.mjs')
  );
  const files = {
    'pchip.js': 'public/tools-shared/pchip.js',
    'tuvi-ansao-engine.js': 'public/tuvi-ansao-engine.js',
    'tuvi-laso-format.js': 'public/tuvi-laso-format.js',
    'vn-timezone.js': 'public/tools-shared/vn-timezone.js',
    'noi-sinh.js': 'public/tools-shared/noi-sinh.js',
    'am-duong.js': 'public/tools-shared/am-duong.js',
  };
  for (const k of Object.keys(files)) files[k] = path.join(R, files[k]);
  const lib = JSON.parse(read('lib/composer/data/vi/thu-vien.json'));
  const run = () => {
    const eng = loadEngine(createEngine(files), {
      sourcesDir: path.join(R, 'lib/composer/data/sources'),
    });
    const k = compose(
      {
        day: 15,
        month: 3,
        year: 1990,
        hour: 23,
        minute: 30,
        gender: 'nu',
        country: 'VN',
        asRecorded: true,
      },
      { library: lib, namXem: 2026, engine: eng, locale: 'vi' }
    );
    if (k.chapters.length !== 23) bad('compose không ra 23 chương');
    if (typeof k.report.laso_text !== 'string' || k.report.laso_text.length < 500)
      bad('report.laso_text rỗng');
    return (
      createHash('sha1')
        .update(k.chapters.map((c) => c.markdown).join('\n'))
        .digest('hex') +
      '|' +
      /3 QUÃNG/.test(k.report.laso_text)
    );
  };
  const sach = run();
  globalThis.Pchip = { slopes: () => [], evalAt: () => 0 };
  const ro = run();
  if (sach !== ro)
    bad('compose PHỤ THUỘC trạng thái global (Pchip rò) — vá #3 hỏng: ' + sach + ' vs ' + ro);
}

if (fail) {
  console.error(`\ncheck:composer — ${fail} lỗi`);
  process.exit(1);
}
console.log(
  '✓ check:composer — vá #1-#3 còn, dữ liệu + đóng gói đủ, compose xác định (không phụ thuộc global)'
);
