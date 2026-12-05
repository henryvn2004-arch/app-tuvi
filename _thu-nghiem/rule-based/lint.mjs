#!/usr/bin/env node
// Lint riêng thư viện khối văn: bắt khối PHỤ THUỘC VỊ TRÍ (mở bằng từ nối mà không có bản
// đứng đầu). Chạy: node _thu-nghiem/rule-based/lint.mjs [đường-dẫn/thu-vien.json]
// Thoát mã 1 nếu có lỗi. Luật và danh sách từ nối: composer/lint.mjs.
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { lint } from './composer/lint.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const duongDan = process.argv[2] || join(HERE, 'thu-vien.json');
const r = lint(JSON.parse(readFileSync(duongDan, 'utf8')));
for (const f of r.loi) console.log(`LỖI ${f.vi_tri}\n    ${f.thong_bao}`);
console.log(`lint vị trí: ${r.loi.length} lỗi · ${r.so_khoi} khối · ${r.so_chuoi} chuỗi đã soát`);
process.exit(r.loi.length ? 1 : 0);
