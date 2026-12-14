// lib/kho/soan.ts — soạn 23 chương luận của một người trong kho bằng bộ ghép rule-based (0 token), dàn bố cục như
// hororacle `lib/celeb-reading.ts`. Dùng chính `lib/composer/vendor` (MỘT nguồn bộ ghép); engine dựng từ cùng 6 file `public/` nhờ
// `lib/composer/engine.ts`. CHỈ phía server. Lá số lấy từ bản ghi giờ an sao (lich.mjs), không tự suy.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compose, loadEngine, type ComposerEngine } from '../composer/vendor/composer/index.mjs';
import { CUNG_NHAN } from '../composer/vendor/composer/chuong.mjs';
import { buildEngineBase } from '../composer/engine';
import { birthChoComposer, type AnSao } from './lich.mjs';

const DATA = join(process.cwd(), 'lib', 'composer', 'data');

/** Bộ ghép thiếu khối thư viện cho lá số này ⇒ KHÔNG dựng bài thiếu (ẩn còn hơn bán/đăng bản có lỗ). */
export class KhoThieuKhoi extends Error {}

let engBase: ReturnType<typeof buildEngineBase> | null = null;
let engCompose: ComposerEngine | null = null;
let library: unknown = null;
/** Engine thô (computeChart) — một instance cho cả trang. */
export const engineKho = () => (engBase ??= buildEngineBase());
const composerEngine = () => (engCompose ??= loadEngine(engineKho(), { sourcesDir: join(DATA, 'sources') }));
const thuVien = () => (library ??= JSON.parse(readFileSync(join(DATA, 'vi', 'thu-vien.json'), 'utf8')));

/** Một chương đã dàn: dòng meta tách thành nhãn, câu then chốt thành trích dẫn, in đậm đầu đoạn, bảng đại vận. */
export interface Chuong {
  no: number;
  key: string;
  title: string;
  /** Cung của chương cung (tên engine, vd "Phu Thê"), từ bảng của bộ ghép. */
  cung?: string;
  labels: string[];
  highlight?: string;
  leads: (string | null)[];
  paragraphs: string[];
  table?: { head: string[]; rows: string[][] };
}

const plain = (s: string) =>
  s
    .replace(/→/g, '›')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .trim();

/** Markdown của bộ ghép → đoạn văn thuần (cùng luật hororacle `markdownToParagraphs`). */
function markdownToParagraphs(md: string): string[] {
  const out: string[] = [];
  for (const block of md.split(/\n{2,}/)) {
    const lines = block.split('\n').map((l) => l.trim());
    if (lines[0]?.startsWith('|')) {
      for (const row of lines) {
        if (/^\|[\s|:-]+\|$/.test(row)) continue;
        out.push(
          plain(
            row
              .replace(/^\||\|$/g, '')
              .split('|')
              .map((c) => c.trim())
              .join(' · ')
          )
        );
      }
      continue;
    }
    const text = plain(lines.map((l) => l.replace(/^>\s?/, '')).join(' '));
    if (text) out.push(text);
  }
  return out;
}

const cells = (row: string) =>
  row
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

/** Cùng luật hororacle `layoutChapter` (lib/celeb-reading.ts). */
export function layoutChapter(no: number, key: string, title: string, md: string): Chuong {
  const cung = (CUNG_NHAN as [string, number, string][]).find(([, , slug]) => key === `cung-${slug}`)?.[0];
  const ch: Chuong = { no, key, title, ...(cung ? { cung } : {}), labels: [], leads: [], paragraphs: [] };
  md.split(/\n{2,}/).forEach((raw, i) => {
    const block = raw.trim();
    if (!block) return;
    const meta = /^\*([^*].*[^*])\*$/.exec(block) || /^>\s?([\s\S]+)$/.exec(block);
    const bold = /^\*\*([^*]+)\*\*$/.exec(block);
    if (i === 0 && (meta || (bold && key.startsWith('dai-van-')))) {
      ch.labels = (meta || bold)![1]
        .replace(/\.$/, '')
        .split(' · ')
        .map((x) => x.trim())
        .filter(Boolean);
    } else if (bold && !ch.highlight) {
      ch.highlight = bold[1];
    } else if (block.startsWith('|')) {
      const rows = block.split('\n').filter((r) => !/^\|[\s|:-]+\|$/.test(r.trim()));
      ch.table = { head: cells(rows[0]), rows: rows.slice(1).map(cells) };
    } else {
      const lead = /^\*\*([^*]+)\*\*\s+([\s\S]+)$/.exec(block);
      for (const para of markdownToParagraphs(lead ? lead[2] : block)) {
        ch.leads.push(lead && !ch.leads.includes(lead[1]) ? lead[1] : null);
        ch.paragraphs.push(para);
      }
    }
  });
  return ch;
}

export interface BaiLuan {
  chuong: Chuong[];
  /** meta của bộ ghép: cục, Mệnh, Thân… (để hiện ở đầu trang, cùng nguồn với bài). */
  meta: { cuc: string; menh: string; than: string };
}

/** 23 chương cho (bản ghi giờ an sao, giới tính, năm xem). Ném KhoThieuKhoi khi thiếu khối; lỗi khác ném nguyên. */
export function soanThuVien(an: AnSao, gender: 'nam' | 'nu', namXem: number): BaiLuan {
  const kq = compose(birthChoComposer(an, gender), {
    library: thuVien(),
    namXem,
    engine: composerEngine(),
    locale: 'vi',
  });
  const thieu = Number((kq.meta as { thong_ke?: { thieu?: number } }).thong_ke?.thieu ?? 0);
  if (thieu > 0) throw new KhoThieuKhoi(`bộ ghép thiếu ${thieu} khối`);
  const m = kq.meta as { cuc?: string; menh?: { cung_chi?: string }; than?: { chi?: string } };
  return {
    chuong: kq.chapters.map((c) => layoutChapter(c.n, String(c.key), String(c.title), c.markdown)),
    meta: { cuc: String(m.cuc ?? ''), menh: String(m.menh?.cung_chi ?? ''), than: String(m.than?.chi ?? '') },
  };
}
