#!/usr/bin/env node
/**
 * BỘ DÒ: trang người của thư viện (lib/kho/mo-hinh.ts + trang-nguoi.ts) dựng ĐÚNG từ bản ghi giờ an sao, bằng CHẠY THẬT trên 2 hàng thật
 * của DB (tests/fixtures/kho, cắt gọn): một người `adb` (giờ ghi nhận → giờ+ngày VN) và một người `doan` (hạng DD có giờ ADB nhưng KHÔNG
 * dùng giờ ghi nhận). Chạy bằng: node --experimental-strip-types --no-warnings --import ./scripts/ts-alias-hooks.mjs scripts/check-kho-trang.mjs
 *   1. đủ 23 chương, mỗi chương có đoạn văn; Mệnh/cục/Thân của bài = cột `menh/cuc/than` của file giờ an sao;
 *   2. adb: hiện giờ địa phương VÀ giờ VN, /nghiem-chung; doan: KHÔNG hiện birth_time (09:30), /xac-dinh-gio-sinh;
 *   3. tên có ký tự đặc biệt (<script>, ", &) bị escape ở mọi chỗ (HTML, meta, JSON-LD); JSON-LD parse được và không có `</script>` thô;
 *   4. người ít sự kiện + không giờ ghi nhận ⇒ noindex; người adb ⇒ index; canonical đúng mục + slug.
 * Red-team: gỡ `esc()` khỏi tên ở trang-nguoi.ts ⇒ mục 3 đỏ; đổi `mucCua` ⇒ mục 2 đỏ.
 */
import fs from 'node:fs';
import path from 'node:path';

const R = process.cwd();
let fail = 0;
const bad = (m) => {
  console.error('✗ ' + m);
  fail++;
};
const ok = (c, m) => c || bad(m);
const fx = (n) => JSON.parse(fs.readFileSync(path.join(R, 'tests/fixtures/kho', n), 'utf8'));
const { dungMoHinh } = await import(path.join(R, 'lib/kho/mo-hinh.ts'));
const { trangNguoiHtml } = await import(path.join(R, 'lib/kho/trang-nguoi.ts'));
const ld = (html) => {
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  return m ? JSON.parse(m[1]) : null;
};

for (const [ten, f] of [
  ['adb-maiwenn.json', fx('adb-maiwenn.json')],
  ['doan-putin.json', fx('doan-putin.json')],
]) {
  const m = dungMoHinh(f.hang, f.hoSo, 2026);
  const { html } = trangNguoiHtml(m);
  const adb = f.hoSo.nguon === 'adb';
  ok(m.bai.chuong.length === 23, `${ten}: ${m.bai.chuong.length} chương ≠ 23`);
  ok(
    m.bai.chuong.every((c) => c.paragraphs.length > 0),
    `${ten}: có chương rỗng`
  );
  ok(m.bai.meta.menh === f.hoSo.menh, `${ten}: Mệnh bài ${m.bai.meta.menh} ≠ file ${f.hoSo.menh}`);
  ok(m.bai.meta.cuc === f.hoSo.cuc, `${ten}: cục bài ${m.bai.meta.cuc} ≠ file ${f.hoSo.cuc}`);
  ok(m.bai.meta.than === f.hoSo.than, `${ten}: Thân bài ${m.bai.meta.than} ≠ file ${f.hoSo.than}`);
  ok(m.daiVan.length === 9, `${ten}: ${m.daiVan.length} đại vận ≠ 9`);
  ok((html.match(/class="chapter"/g) || []).length === 23, `${ten}: HTML không đủ 23 chương`);
  ok(m.muc === (adb ? 'nghiem-chung' : 'xac-dinh-gio-sinh'), `${ten}: sai mục ${m.muc}`);
  ok(
    html.includes(`<link rel="canonical" href="https://www.tuviminhbao.com/${m.muc}/${m.slug}">`),
    `${ten}: canonical sai`
  );
  if (adb) {
    ok(
      html.includes('01:25') && html.includes('06:25'),
      `${ten}: adb phải hiện giờ địa phương 01:25 VÀ giờ VN 06:25`
    );
    ok(m.indexable && html.includes('content="index, follow'), `${ten}: người adb phải index`);
  } else {
    ok(!html.includes('09:30'), `${ten}: doan KHÔNG được hiện birth_time (09:30)`);
    ok(
      !m.indexable && html.includes('content="noindex, follow"'),
      `${ten}: doan ít sự kiện phải noindex`
    );
  }
  const j = ld(html);
  ok(
    j &&
      j['@graph']?.some((x) => x['@type'] === 'Person') &&
      j['@graph'].some((x) => x['@type'] === 'BreadcrumbList'),
    `${ten}: JSON-LD thiếu Person/BreadcrumbList`
  );
}

// escape: tên độc hại đi qua MỌI chỗ
const f = fx('adb-maiwenn.json');
const hang = {
  ...f.hang,
  name: `Evil <script>alert(1)</script> "x" & 'y'`,
  occupation: '<img src=x onerror=alert(2)>',
};
const m = dungMoHinh(hang, f.hoSo, 2026);
const { html } = trangNguoiHtml(m);
ok(!html.includes('<script>alert(1)'), 'escape: <script> từ tên lọt ra HTML');
ok(!html.includes('<img src=x'), 'escape: <img> từ nghề lọt ra HTML');
const ldRaw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1];
ok(!ldRaw.includes('</'), 'escape: JSON-LD chứa "</" thô');
ok(JSON.parse(ldRaw)['@graph'][0].name === hang.name, 'escape: JSON-LD làm hỏng tên');
ok(/<title>[^<]*&lt;script&gt;/.test(html), 'escape: <title> không escape');

if (fail) {
  console.error(`\n${fail} lỗi.`);
  process.exit(1);
}
console.log(
  '✅ check:khotrang — 2 hàng thật (adb + doan) dựng đủ 23 chương, đúng Mệnh/cục/Thân của file, escape an toàn.'
);
