// lib/nghiem-chung/so-engine.ts
// ============================================================
// Văn biên tập của hồ sơ Nghiệm Chứng KHÔNG chép số do engine tính — nó TRỎ tới số đó, trang điền lúc render.
//
// Vì sao: engine đổi (PR #1320 sửa bộ chính tinh Nhân Hoà) thì bảng điểm trên trang đổi theo, còn câu "Điểm 2.6
// chấm hạn xấu…" chép cứng thì ở lại ⇒ một trang tự mâu thuẫn (bảng 1,4 · lời 2,6), không bộ dò nào kêu.
//
// Mã (cùng họ mã câu của engine-ref.ts):
//   {DV4.diem}          điểm đại vận thứ 4 của lá số giờ chính
//   {C.Quan Lộc.diem}   điểm cung Quan Lộc của lá số giờ chính
//   {DV3.diem@Dần}      … của lá số canh giờ Dần (giờ cạnh `gioRanhGioi`, hoặc một dòng bảng 12 giờ `gioDoan`)
// Mã không giải được (đại vận chưa chấm, cung sai tên) ⇒ "—", không bao giờ in mã thô ra trang.
// Khuôn mã + bộ dò số ghi cứng: so-cung.mjs · `npm run check:ncso` (scripts/check-nc-so.mjs).
// ============================================================
import { CHI_NAMES, parseGioSinh } from '@/lib/mcp/tools/_shared';
import type { HoSoNghiemChung } from './types';
import { applyProse, extractProse } from './i18n/prose';
import { MA_SO } from './so-cung.mjs';

export { MA_SO };

/** Điểm của một lá số, rút từ kết quả luanGiaiTool (`cung[].diem`, `dai_van[].diem`). */
export interface BangSo {
  C: Record<string, number | null>;
  DV: Record<string, number | null>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function bangSoTu(ls: any): BangSo | null {
  if (!ls) return null;
  const C: BangSo['C'] = {};
  const DV: BangSo['DV'] = {};
  for (const c of ls.cung || []) C[c.ten] = c.diem ?? null;
  for (const d of ls.dai_van || []) DV[String(d.thu_tu)] = d.diem ?? null;
  return { C, DV };
}

/** Canh giờ mà các mã trong văn trỏ tới (`undefined` = giờ chính). */
export function chiDuocTro(texts: string[]): Set<string | undefined> {
  const s = new Set<string | undefined>();
  for (const t of texts) for (const m of t.matchAll(MA_SO)) s.add(m[2]);
  return s;
}

export function dienSo(text: string, bang: (chi?: string) => BangSo | null, fmt: (d: number | null) => string): string {
  return text.replace(MA_SO, (_all, ma: string, chi?: string) => {
    const b = bang(chi);
    if (!b) return '—';
    const v = ma.startsWith('DV') ? b.DV[ma.slice(2)] : b.C[ma.slice(2)];
    return fmt(v ?? null);
  });
}

/**
 * Điền mọi mã trong văn xuôi của hồ sơ (bản gốc hoặc bản đã ghép dịch). `laSoGio(gio)` trả kết quả luanGiaiTool
 * cho giờ đồng hồ `gio` — truyền hàm đang có của trang để không tính lại lá số giờ chính.
 * Canh giờ ⇒ giờ đồng hồ: giờ chính → `sinh.gioEngine`; giờ cạnh → `gioRanhGioi.gioThay`; còn lại → giờ đại diện
 * của canh (Tý 0, Sửu 2 … Hợi 22) — đúng giờ mà bước sinh hồ sơ đã dùng (lib/nghiem-chung/sinh/doan.ts `gioDaiDien`).
 */
export async function dienSoHoSo(
  h: HoSoNghiemChung,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  laSoGio: (gio: number) => Promise<any>,
  fmt: (d: number | null) => string,
): Promise<HoSoNghiemChung> {
  const p = extractProse(h);
  const vals = Object.values(p.f);
  const chis = chiDuocTro(vals);
  if (!chis.size) return h;
  const chiChinh = CHI_NAMES[parseGioSinh(h.sinh.gioEngine)];
  const gioCua = (chi?: string): number | null => {
    if (!chi || chi === chiChinh) return h.sinh.gioEngine;
    if (h.gioRanhGioi && chi === CHI_NAMES[parseGioSinh(h.gioRanhGioi.gioThay)]) return h.gioRanhGioi.gioThay;
    const i = CHI_NAMES.indexOf(chi);
    return i < 0 ? null : i * 2;
  };
  const bang = new Map<string | undefined, BangSo | null>();
  await Promise.all(
    [...chis].map(async (chi) => {
      const g = gioCua(chi);
      bang.set(chi, g == null ? null : bangSoTu(await laSoGio(g)));
    }),
  );
  const f: Record<string, string> = {};
  for (const [k, v] of Object.entries(p.f)) f[k] = dienSo(v, (chi) => bang.get(chi) ?? null, fmt);
  return applyProse(h, { ten: h.ten, ngheNghiep: h.ngheNghiep, f });
}
