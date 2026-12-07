// lib/composer/index.ts
// ============================================================
// Bộ ghép luận giải Tử Vi RULE-BASED (vendor từ hororacle, xem SOURCE.md) cho
// Luận Giải phần 1-13 + Chu Trình Cuộc Đời phần 14-23 — 0 token model.
// Phần 24 (Tiểu Vận Năm Xem) và Vận Hạn 12 Tháng KHÔNG có chương tương đương ⇒ đi LLM như cũ.
//
// Hợp đồng với route /api/lasotuvi:
//   • trả `{ ok:true, text }` hoặc `{ ok:false, reason }` — KHÔNG BAO GIỜ ném. Mọi lý do hỏng
//     (thiếu birth, năm ngoài bảng âm lịch, lá số server dựng ≠ lá số client đang hiển thị…)
//     đều để route rơi về đường LLM cũ: thà tốn token còn hơn bán luận của MỘT LÁ SỐ KHÁC.
//   • CỔNG KHỚP: văn bản lá số server dựng từ `birth` phải TRÙNG văn bản `laSoText` client gửi
//     (bỏ dòng Ngũ Hành Tứ Trụ — chỉ client nạp engine Tử Bình).
//   • Dữ liệu 6,4 MB đọc bằng fs lúc chạy (KHÔNG import tĩnh ⇒ không vào bundle); file được đóng vào hàm
//     serverless nhờ `outputFileTracingIncludes` ở next.config.mjs.
// ============================================================
import { readFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';
import { compose, giaiNoiSinh, loadEngine } from './vendor/composer/index.mjs';
import type { ComposerEngine } from './vendor/composer/index.mjs';
import { buildEngineBase } from './engine';

const ROOT = process.cwd();
const DATA = join(ROOT, 'lib', 'composer', 'data');

/** Phần composer phủ: 1-13 (laso) + 14-23 (chu-trinh-cuoc-doi). 24 = Tiểu Vận Năm Xem → LLM. */
export const COMPOSER_PHAN_MIN = 1;
export const COMPOSER_PHAN_MAX = 23;

/** Giờ/nơi sinh client gửi thêm. Sinh ở VN: ngày + giờ ĐÃ quy đổi múi giờ VN (đúng thứ client dựng lá số). Nơi khác: giờ GỐC + `country` + `tz`. */
export interface ComposerBirthIn {
  day: number;
  month: number;
  year: number;
  hour: number;
  minute: number;
  country?: string;
  tz?: string | null;
}

export type ComposeOutcome = { ok: true; text: string; ms: number } | { ok: false; reason: string };

let engineCache: ComposerEngine | null = null;
let libraryCache: unknown = null;

function getEngine(): ComposerEngine {
  return (engineCache ??= loadEngine(buildEngineBase(), { sourcesDir: join(DATA, 'sources') }));
}
function getLibrary(): unknown {
  return (libraryCache ??= JSON.parse(readFileSync(join(DATA, 'vi', 'thu-vien.json'), 'utf8')));
}

// ── Cache bộ nhớ: client gọi 23 lần cho CÙNG một lá số ⇒ ghép MỘT lần, lấy 23 chương ──
interface Composed {
  chapters: { n: number; markdown: string }[];
}
const CACHE_MAX = 24;
const cache = new Map<string, Composed>();

/**
 * Chuẩn hoá để so hai bản lá số. Bỏ HAI loại dòng chỉ một phía có:
 *  • `[NGŨ HÀNH TỨ TRỤ …]` — client thêm (cần engine Tử Bình, server không nạp);
 *  • `[3 QUÃNG TRONG ĐẠI VẬN …]` — client có Pchip; engine của composer cố ý che Pchip (xem SOURCE.md vá #3).
 * Mọi dòng khác (sao, cung, đại vận, sao lưu, Tuần/Triệt…) phải TRÙNG từng chữ.
 */
export function normalizeLaSo(t: string): string {
  return String(t)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => {
      const x = l.trim();
      return !x.startsWith('[NGŨ HÀNH TỨ TRỤ') && !x.startsWith('[3 QUÃNG TRONG ĐẠI VẬN');
    })
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .trim();
}

/** Client chưa dựng blockquote markdown (`> …`) — bỏ dấu mở để dòng đầu chương 1 không hiện chữ `>`. */
export function stripBlockquote(md: string): string {
  return md.replace(/^>[ \t]?/gm, '');
}

const GIO_HOURS = [23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21];

/**
 * Văn bản lá số của CHÍNH engine bộ ghép dựng cho `birth` — cùng chuỗi bước với `compose()` (giaiNoiSinh → âm lịch → an sao →
 * formatLaSoV2). Dựng lại ở đây thay vì sửa vendor để lấy `report.laso_text`; test đối chiếu với lá số client nên trôi là lộ.
 */
function laSoTextOf(birth: Parameters<typeof giaiNoiSinh>[0], gender: 'nam' | 'nu', namXem: number): string {
  const eng = getEngine();
  const E = eng.E as Record<string, (...a: unknown[]) => any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const ns = giaiNoiSinh(birth, eng) as { ngay: number; thang: number; nam: number; gio: number; phut: number; lich: string };
  const gioIdx = (eng.VnTimezone as { hourMinToGioIdx: (h: number, m: number) => number }).hourMinToGioIdx(ns.gio, ns.phut);
  const conv = E.convertDuongToAm(ns.ngay, ns.thang, ns.nam, GIO_HOURS[gioIdx], ns.lich);
  if (!conv || !conv.amLich) return '';
  const al = conv.amLich;
  const ls = E.anSaoLaSo({ ngayAL: al.day, thangAL: al.month, namAL: al.year, canNam: conv.canNam, chiNam: conv.chiNam, gioIdx, gioitinh: gender, namXem });
  return String(E.formatLaSoV2(ls) || '');
}

const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export function composeLuanGiaiPhan(args: {
  phan: number;
  laSoText: string;
  gioiTinh: unknown;
  namXem: unknown;
  birth: unknown;
}): ComposeOutcome {
  const t0 = Date.now();
  try {
    const { phan, laSoText } = args;
    if (!int(phan) || phan < COMPOSER_PHAN_MIN || phan > COMPOSER_PHAN_MAX) return { ok: false, reason: 'phan-ngoai-pham-vi' };
    const b = args.birth as Partial<ComposerBirthIn> | null | undefined;
    if (!b || typeof b !== 'object') return { ok: false, reason: 'thieu-birth' };
    const g = args.gioiTinh === 'nam' || args.gioiTinh === 'nu' ? (args.gioiTinh as 'nam' | 'nu') : null;
    if (!g) return { ok: false, reason: 'gioi-tinh' };
    if (!int(b.day) || !int(b.month) || !int(b.year) || !int(b.hour) || !int(b.minute ?? 0)) return { ok: false, reason: 'birth-khong-hop-le' };
    if (b.year < 1900 || b.year > 2100) return { ok: false, reason: 'ngoai-bang-am-lich' };
    const xem = Number(args.namXem);
    if (!int(xem) || xem < 1900 || xem > 2200) return { ok: false, reason: 'nam-xem' };
    const country = String(b.country || 'VN').toUpperCase();
    const tz = typeof b.tz === 'string' && b.tz ? b.tz : null;
    const vn = country === 'VN';

    const key = createHash('sha1')
      .update([laSoText, g, xem, b.day, b.month, b.year, b.hour, b.minute ?? 0, country, tz || ''].join('|'))
      .digest('hex');
    let got = cache.get(key);
    if (!got) {
      const birthForCompose = {
        day: b.day,
        month: b.month,
        year: b.year,
        hour: b.hour,
        minute: b.minute ?? 0,
        gender: g,
        country,
        tz,
        // VN: client đã đổi giờ sang múi VN lịch sử rồi (TuviForm.getData) ⇒ đọc NGUYÊN giờ, không đổi lần hai.
        ...(vn ? { asRecorded: true } : {}),
      };
      const kq = compose(birthForCompose, { library: getLibrary(), namXem: xem, engine: getEngine(), locale: 'vi' });
      const serverText = laSoTextOf(birthForCompose, g, xem);
      if (!serverText || normalizeLaSo(serverText) !== normalizeLaSo(laSoText)) return { ok: false, reason: 'lech-la-so' };
      got = { chapters: kq.chapters.map((c) => ({ n: c.n, markdown: c.markdown })) };
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
      cache.set(key, got);
    }
    const ch = got.chapters.find((c) => c.n === phan);
    if (!ch || !ch.markdown.trim()) return { ok: false, reason: 'chuong-rong' };
    return { ok: true, text: stripBlockquote(ch.markdown).trim(), ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, reason: 'loi: ' + (e as Error).message };
  }
}

// ── Công tắc tắt khẩn (app_config 'luan_giai.composer' = 'off'), đọc có TTL ngắn ──
// Đọc hụt/thiếu khoá = BẬT (hướng đường rẻ). Tắt = mọi phần quay về LLM, không cần deploy.
let switchAt = 0;
let switchOn = true;
export async function composerEnabled(read: () => Promise<unknown>): Promise<boolean> {
  const now = Date.now();
  if (now - switchAt < 30_000) return switchOn;
  try {
    switchOn = String(await read()).toLowerCase() !== 'off';
  } catch (e) {
    console.error('[composer] đọc công tắc hỏng, giữ trạng thái cũ:', (e as Error).message);
  }
  switchAt = now;
  return switchOn;
}
