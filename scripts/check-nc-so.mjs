#!/usr/bin/env node
// scripts/check-nc-so.mjs — CẤM số engine ghi cứng trong văn hồ sơ Nghiệm Chứng (data/nghiem-chung/ho-so/*.json.gz).
//
// Vì sao: PR #1320 đổi điểm đại vận (Nhân Hoà) ⇒ bảng điểm trên trang (tính bằng engine) ra 1,4 mà lời biên tập
// chép cứng "Điểm 2.6 …" ⇒ trang tự mâu thuẫn, không ai kêu. Văn phải trỏ mã {DV4.diem} (lib/nghiem-chung/so-engine.ts).
//
// 1. Mọi mã {…} đúng cú pháp (đại vận 1–12, tên cung, canh giờ) — mã hỏng thì trang in nguyên chữ.
// 2. Số trông như điểm engine (khuôn: lib/nghiem-chung/so-cung.mjs) — KHOÁ CÓC: hồ sơ chỉ được có tối đa số chỗ ghi
//    trong data/nghiem-chung/so-cung-ton.json (nợ lúc chuyển đổi 2026-12-03: câu nói KHOẢNG "4.0–4.3", "đều dưới 3.5"
//    và câu không định danh được số trỏ tới đâu). Thêm chỗ mới ⇒ đỏ. Sửa bớt nợ ⇒ chạy `--cap-nhat` để hạ trần.
// 3. Đột biến: tự chèn số ghi cứng/mã hỏng vào bản sao rồi assert bộ dò BẮT ĐƯỢC (xanh oan nguy hơn đỏ oan).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { timSoCung, loiMa, truongVan } from '../lib/nghiem-chung/so-cung.mjs';

const ROOT = process.cwd();
const DIR = join(ROOT, 'data', 'nghiem-chung', 'ho-so');
const TON = join(ROOT, 'data', 'nghiem-chung', 'so-cung-ton.json');
const CAP_NHAT = process.argv.includes('--cap-nhat');

/** @returns {{ so: { k: string, so: string, ngu: string }[], ma: string[] }} */
function quet(h) {
  const so = [];
  const ma = [];
  for (const [k, v, chiDiem] of truongVan(h)) {
    for (const x of timSoCung(v, { chiDiem }))
      so.push({ k, so: x.so, ngu: v.slice(Math.max(0, x.i - 40), x.i + 10) });
    for (const e of loiMa(v)) ma.push(`${k}: ${e}`);
  }
  return { so, ma };
}

// ── 3. Đột biến trước: bộ dò phải bắt được trước khi tin kết quả của nó ──
const MAU = {
  traLoiNgan: 'x',
  banMenh: [
    {
      laSoNoi: 'Cung Quan Lộc {C.Quan Lộc.diem}/10: công danh.',
      doiThat: 'Đạt 699,1 điểm; thi 4,8 trên 6; sinh 2/10/1990.',
    },
  ],
  daiVan: [{ vi: 'Điểm {DV4.diem} chấm xấu.', doiThat: 'Đại vận 3 chỉ có 2 lần ra sân.' }],
  namMoc: [],
  ketLuanBienTap: ['Đại vận 1992–2001 vào {DV3.diem@Dần}, cao.'],
  faq: [],
};
const sach = quet(MAU);
const dotBien = [
  ['số thập phân', (h) => (h.daiVan[0].vi = 'Điểm 2.6 chấm xấu.'), 'so'],
  ['số nguyên sau "điểm"', (h) => (h.daiVan[0].vi = 'Điểm 7 chỉ đúng nửa vời.'), 'so'],
  ['dấu phẩy + /10', (h) => (h.banMenh[0].laSoNoi = 'Cung Quan Lộc 3,7/10: công danh.'), 'so'],
  ['đời thật có "mức"', (h) => (h.banMenh[0].doiThat = 'Trái hẳn mức 2.6 điểm xấu.'), 'so'],
  ['giờ cạnh trong kết luận', (h) => (h.ketLuanBienTap[0] = 'Lá số giờ cạnh cho 7.9 (tốt).'), 'so'],
  ['mã thiếu ngoặc', (h) => (h.daiVan[0].vi = 'Điểm {DV4.diem chấm xấu.'), 'ma'],
  ['mã đại vận 13', (h) => (h.daiVan[0].vi = 'Điểm {DV13.diem} chấm xấu.'), 'ma'],
  ['mã sai tên cung', (h) => (h.banMenh[0].laSoNoi = 'Cung {C.Quan Loc.diem}.'), 'ma'],
  ['mã sai canh giờ', (h) => (h.ketLuanBienTap[0] = 'Vào {DV3.diem@Dan}.'), 'ma'],
];
const errs = [];
if (sach.so.length || sach.ma.length)
  errs.push(`đột biến: mẫu SẠCH bị báo oan — ${JSON.stringify(sach)}`);
for (const [ten, bien, loai] of dotBien) {
  const h = JSON.parse(JSON.stringify(MAU));
  bien(h);
  const r = quet(h);
  if (!r[loai].length) errs.push(`đột biến "${ten}" KHÔNG bị bắt — bộ dò đang xanh oan`);
}

// ── 1 + 2. Quét kho ──
const ton = CAP_NHAT ? {} : JSON.parse(readFileSync(TON, 'utf8'));
const moi = {};
let tong = 0;
let soFile = 0;
for (const f of readdirSync(DIR)
  .filter((x) => x.endsWith('.json.gz'))
  .sort()) {
  soFile++;
  const h = JSON.parse(gunzipSync(readFileSync(join(DIR, f))).toString('utf8'));
  const { so, ma } = quet(h);
  for (const e of ma) errs.push(`${h.slug} · ${e}`);
  if (!so.length) continue;
  moi[h.slug] = so.length;
  tong += so.length;
  const tran = ton[h.slug] ?? 0;
  if (!CAP_NHAT && so.length > tran)
    errs.push(
      `${h.slug}: ${so.length} số engine ghi cứng (trần ${tran}) — dùng mã {DV<n>.diem} / {C.<cung>.diem} / …@<canh giờ>:\n` +
        so.map((x) => `    ${x.k}: "…${x.ngu}…"`).join('\n')
    );
}
if (!soFile)
  errs.push(`không đọc được hồ sơ nào ở ${DIR} — bộ dò không được xanh khi không quét gì`);

if (CAP_NHAT) {
  writeFileSync(TON, JSON.stringify(moi, null, 0).replace(/,"/g, ',\n"') + '\n');
  console.log(`check:ncso — đã ghi trần mới: ${Object.keys(moi).length} hồ sơ, ${tong} chỗ.`);
}
if (errs.length) {
  console.error(`\n✗ check:ncso — ${errs.length} lỗi:\n`);
  for (const e of errs.slice(0, 60)) console.error('  ' + e);
  if (errs.length > 60) console.error(`  … và ${errs.length - 60} lỗi nữa`);
  process.exit(1);
}
const tonTong = Object.values(ton).reduce((a, b) => a + b, 0);
console.log(
  `✓ check:ncso — ${soFile} hồ sơ: mã số engine đúng cú pháp; số ghi cứng còn ${tong} chỗ ở ${Object.keys(moi).length} hồ sơ` +
    (CAP_NHAT
      ? ''
      : ` (trần ${tonTong}${tong < tonTong ? ' — đã bớt nợ, chạy `node scripts/check-nc-so.mjs --cap-nhat` để hạ trần' : ''})`) +
    `; ${dotBien.length} đột biến đều bị bắt.`
);
