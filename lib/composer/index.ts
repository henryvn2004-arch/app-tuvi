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
import { createEngine } from './vendor/lib/engine-core.mjs';
import { compose, loadEngine } from './vendor/composer/index.mjs';
import type { ComposerEngine } from './vendor/composer/index.mjs';

const ROOT = process.cwd();
const DATA = join(ROOT, 'lib', 'composer', 'data');

/** 6 file engine của app-tuvi — MỘT nguồn với lib/engine/laso.ts và các trang client. */
const ENGINE_FILES: Record<string, string> = {
  'pchip.js': join(ROOT, 'public', 'tools-shared', 'pchip.js'),
  'tuvi-ansao-engine.js': join(ROOT, 'public', 'tuvi-ansao-engine.js'),
  'tuvi-laso-format.js': join(ROOT, 'public', 'tuvi-laso-format.js'),
  'vn-timezone.js': join(ROOT, 'public', 'tools-shared', 'vn-timezone.js'),
  'noi-sinh.js': join(ROOT, 'public', 'tools-shared', 'noi-sinh.js'),
  'am-duong.js': join(ROOT, 'public', 'tools-shared', 'am-duong.js'),
};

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
  return (engineCache ??= loadEngine(createEngine(ENGINE_FILES), { sourcesDir: join(DATA, 'sources') }));
}
function getLibrary(): unknown {
  return (libraryCache ??= JSON.parse(readFileSync(join(DATA, 'vi', 'thu-vien.json'), 'utf8')));
}

// ── Cache bộ nhớ: client gọi 23 lần cho CÙNG một lá số ⇒ ghép MỘT lần, lấy 23 chương ──
interface Composed {
  chapters: { n: number; key: string; title: string; markdown: string }[];
  /** `meta.thong_ke.thieu` của bộ ghép: số khối thư viện còn thiếu (>0 ⇒ bài luận có lỗ hổng). */
  thieu: number;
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

const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

type ComposeAllCore = { ok: true; got: Composed } | { ok: false; reason: string };

/** Lõi dùng chung: kiểm đầu vào → ghép (cache bộ nhớ) → CỔNG KHỚP lá số. Không bao giờ ném. */
function composeCore(args: { laSoText: string; gioiTinh: unknown; namXem: unknown; birth: unknown }): ComposeAllCore {
  try {
    const { laSoText } = args;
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
      const kq = compose(
        {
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
        },
        { library: getLibrary(), namXem: xem, engine: getEngine(), locale: 'vi' },
      );
      const serverText = String((kq.report as { laso_text?: string }).laso_text || '');
      if (!serverText || normalizeLaSo(serverText) !== normalizeLaSo(laSoText)) return { ok: false, reason: 'lech-la-so' };
      got = {
        chapters: kq.chapters.map((c) => ({ n: c.n, key: String(c.key), title: String(c.title), markdown: c.markdown })),
        thieu: Number((kq.meta as { thong_ke?: { thieu?: number } }).thong_ke?.thieu ?? 0),
      };
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
      cache.set(key, got);
    }
    return { ok: true, got };
  } catch (e) {
    return { ok: false, reason: 'loi: ' + (e as Error).message };
  }
}

export function composeLuanGiaiPhan(args: {
  phan: number;
  laSoText: string;
  gioiTinh: unknown;
  namXem: unknown;
  birth: unknown;
}): ComposeOutcome {
  const t0 = Date.now();
  const { phan } = args;
  if (!int(phan) || phan < COMPOSER_PHAN_MIN || phan > COMPOSER_PHAN_MAX) return { ok: false, reason: 'phan-ngoai-pham-vi' };
  const r = composeCore(args);
  if (!r.ok) return r;
  const ch = r.got.chapters.find((c) => c.n === phan);
  if (!ch || !ch.markdown.trim()) return { ok: false, reason: 'chuong-rong' };
  return { ok: true, text: stripBlockquote(ch.markdown).trim(), ms: Date.now() - t0 };
}

export interface ComposedChapter {
  n: number;
  key: string;
  title: string;
  /** Markdown NGUYÊN của bộ ghép (còn dòng meta `> …` / `*…*`) — trang tự dàn bố cục kiểu Hororacle. */
  markdown: string;
}
export type ComposeAllOutcome = { ok: true; chapters: ComposedChapter[]; ms: number } | { ok: false; reason: string };

/**
 * Trang "Luận Giải Tử Vi" (`/api/luan-giai-tuvi`): TOÀN BỘ 23 chương một lượt. Khác `composeLuanGiaiPhan` ở chỗ
 * thà ẨN còn hơn bán bản thiếu: `meta.thong_ke.thieu > 0` hoặc chương rỗng/thiếu ⇒ `ok:false` (route hoàn Lượng).
 */
export function composeLuanGiaiAll(args: { laSoText: string; gioiTinh: unknown; namXem: unknown; birth: unknown }): ComposeAllOutcome {
  const t0 = Date.now();
  const r = composeCore(args);
  if (!r.ok) return r;
  if (r.got.thieu > 0) return { ok: false, reason: `thieu-khoi:${r.got.thieu}` };
  const chapters = r.got.chapters.filter((c) => c.n >= COMPOSER_PHAN_MIN && c.n <= COMPOSER_PHAN_MAX);
  const have = new Set(chapters.filter((c) => c.markdown.trim()).map((c) => c.n));
  for (let n = COMPOSER_PHAN_MIN; n <= COMPOSER_PHAN_MAX; n++) if (!have.has(n)) return { ok: false, reason: `chuong-rong:${n}` };
  return { ok: true, chapters, ms: Date.now() - t0 };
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
