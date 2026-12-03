// scripts/nghiem-chung/dump-ref.ts — in câu engine của mọi mã laSoRef trong hồ sơ + toàn bộ câu C.*/DV* (cho doi-ma-ref.py).
//   npx tsx scripts/nghiem-chung/dump-ref.ts <thư-mục-hồ-sơ> > ref.jsonl
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { banKeLaSo, banKeNam, bangTra } from '@/lib/nghiem-chung/engine-ref';
async function main(dir: string) {
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json.gz')).sort()) {
    const h = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString('utf8'));
    const refs = [...h.banMenh, ...h.daiVan, ...h.namMoc].flatMap((r: { laSoRef?: string[] }) => r.laSoRef || []);
    if (!refs.length) continue;
    const ke = await banKeLaSo(h.sinh.ngay, h.sinh.gioEngine, h.gioiTinh);
    if (!ke) { process.stdout.write(JSON.stringify({ slug: h.slug, loi: 1 }) + '\n'); continue; }
    const nams = await Promise.all(h.namMoc.map((n: { nam: number }) => banKeNam(h.sinh.ngay, h.sinh.gioEngine, h.gioiTinh, n.nam)));
    const tra = bangTra(ke, nams);
    // toàn bộ câu C.* để dò chỗ câu dời tới
    const all: Record<string, string> = {};
    for (const [k, v] of tra) if (k.startsWith('C.') || k.startsWith('DV')) all[k] = v;
    const r: Record<string, string | null> = {};
    for (const x of refs) r[x] = tra.get(x) ?? null;
    process.stdout.write(JSON.stringify({ slug: h.slug, r, all }) + '\n');
  }
}
void main(process.argv[2]);
