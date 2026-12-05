// scripts/nghiem-chung/dump-so.ts — in ĐIỂM ENGINE (cung + đại vận) của mọi lá số mà văn hồ sơ có thể nhắc tới:
// giờ chính, giờ cạnh (gioRanhGioi), và đủ 12 canh giờ với hồ sơ đoán giờ (bảng 12 giờ).
// Dùng cho scripts/nghiem-chung/thay-so.ts: chạy ở bản engine ĐÃ SINH hồ sơ (vd worktree origin/main) để
// lấy số CŨ đối chiếu, chạy ở bản hiện tại để lấy số MỚI.
//   npx tsx scripts/nghiem-chung/dump-so.ts <thư-mục-hồ-sơ> > so.jsonl
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { luanGiaiTool } from '@/lib/mcp/tools/luan-giai';
import { CHI_NAMES, parseGioSinh } from '@/lib/mcp/tools/_shared';
import { NOI_BO } from '@/lib/nghiem-chung/engine-ref';
import { gioDaiDien } from '@/lib/nghiem-chung/sinh/doan';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const HANG: Record<string, string> = { '🟢': 'tot', '🟡': 'vua', '🔴': 'xau' };

async function bang(ngay: string, gio: number, gt: string) {
  const r = (await luanGiaiTool.run({ ngay_duong: ngay, gio_sinh: gio, gioi_tinh: gt as 'nam' }, NOI_BO)) as Any;
  if (!r || r.error) return null;
  const C: Record<string, number | null> = {};
  for (const c of r.cung) C[c.ten] = c.diem ?? null;
  const DV: Record<string, [number | null, string, string, number, number]> = {};
  for (const d of r.dai_van) DV[d.thu_tu] = [d.diem ?? null, HANG[d.flag] || (d.diem == null ? 'na' : 'vua'), d.cung, d.tuoi_tu, d.tuoi_den];
  return { C, DV };
}

async function main(dir: string) {
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json.gz')).sort()) {
  const h = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString('utf8'));
  const chiChinh = CHI_NAMES[parseGioSinh(h.sinh.gioEngine)];
  const gio: Record<string, number> = { [chiChinh]: h.sinh.gioEngine };
  if (h.gioRanhGioi) gio[CHI_NAMES[parseGioSinh(h.gioRanhGioi.gioThay)]] = h.gioRanhGioi.gioThay;
  if (h.gioDoan) CHI_NAMES.forEach((c, i) => (gio[c] ??= gioDaiDien(i)));
  const out: Record<string, Any> = {};
  for (const [chi, g] of Object.entries(gio)) out[chi] = await bang(h.sinh.ngay, g, h.gioiTinh);
  process.stdout.write(JSON.stringify({ slug: h.slug, chi: chiChinh, bang: out }) + '\n');
}
}

void main(process.argv[2]);
