// Minimal types for composer/index.mjs (the module itself is plain ESM).
export interface ComposeBirth {
  day: number;
  month: number;
  year: number;
  hour: number;
  minute: number;
  gender: 'nam' | 'nu';
  country?: string;
  tz?: string | null;
  /** Library profiles: read the clock hour as recorded, Vietnamese calendar (engine `asRecorded`). */
  asRecorded?: boolean;
}
/** Locale codes the composer has a frame-text table for (composer/locale/). vi is canonical; the rest are drafts. */
export type ComposerLocale = 'vi' | 'en' | 'zh-hant' | 'ja' | 'ko' | 'es';
export interface ComposedChapter {
  n: number;
  key: string;
  title: string;
  markdown: string;
}
export interface ComposeResult {
  meta: Record<string, any>;
  chapters: ComposedChapter[];
  report: Record<string, any>;
}
export interface ComposerEngine {
  E: Record<string, any>;
  VnTimezone: any;
  NoiSinh: any;
  cachCucAll: unknown[];
  starNames: string[];
}
export declare function loadEngine(base?: object | string, opts?: { sourcesDir?: string }): ComposerEngine;
export declare function compose(
  birth: ComposeBirth,
  opts: {
    library: unknown;
    namXem: number;
    engine?: ComposerEngine;
    locale?: ComposerLocale;
    ten?: (vi: string, kind?: string) => string;
    debug?: boolean;
  },
): ComposeResult;
export declare function dungMarkdown(kq: ComposeResult): string;
export declare function giaiNoiSinh(birth: ComposeBirth, eng: ComposerEngine): Record<string, any>;
export declare function lint(
  library: unknown,
  opts?: { locale?: ComposerLocale },
): {
  loi: { vi_tri: string; thong_bao: string }[];
  so_khoi: number;
  so_chuoi: number;
};
export declare function tuNoiDau(p: string, locale?: ComposerLocale): string | null;
export declare function lintLocale(
  library: unknown,
  viLibrary: unknown,
  locale: Exclude<ComposerLocale, 'vi'>,
  opts?: { choPhep?: string[]; nghiemNgat?: boolean; baoThieu?: boolean },
): { loi: { vi_tri: string; thong_bao: string }[]; so_chuoi: number; so_thieu: number; so_thua: number };
export declare function dungTen(
  thuatNgu: unknown,
  locale: ComposerLocale,
): (vi: string, kind?: string) => string;
export declare function layBang(locale?: ComposerLocale): Record<string, any>;
export declare const BANG_LOCALE: Record<ComposerLocale, Record<string, any>>;
export declare const MA_LOCALE: ComposerLocale[];
export declare const TU_NOI: unknown;
export declare class NganSach {
  constructor(cfg: unknown, entities: string[], locale?: ComposerLocale);
  them(s: string): void;
  thongKe(n: number): { vuot_cum: { cum: string; so_lan: number }[]; so_vuot: number };
}
export declare function inThongKe(ns: unknown): string;
export declare function khungChuong(
  namXem: number,
  daiVans: unknown[],
  locale?: ComposerLocale,
): ComposedChapter[];
export declare const PHAN_LABELS: Record<number, string>;
export declare const THU_TU_CUNG: string[];
export interface BocTieuSu {
  slug: string;
  su_kien: {
    nam: number;
    loai: string;
    huong: 'tot' | 'xau';
    muc: 1 | 2 | 3;
    ghi: string;
    ghi_en?: string;
  }[];
  giai_doan: { tu: number; den: number; chat: 'tot' | 'vua' | 'xau' }[];
  net: Record<string, number | string>;
}
export interface DongNghiemChung {
  ketLuan: 'khop' | 'truot';
  [k: string]: unknown;
}
export interface GioDaCham {
  i: number;
  chi: string;
  menh: string;
  banMenh: DongNghiemChung[];
  daiVan: DongNghiemChung[];
  namMoc: DongNghiemChung[];
  tyLe: { banMenh: number | null; daiVan: number | null; namMoc: number | null };
  tong: number;
}
export declare function xacDinhGio(
  engine: { computeChart: (input: any) => any },
  opts: { ngay: string; gioiTinh: 'nam' | 'nu'; boc: BocTieuSu; namXem?: number },
): { gio: GioDaCham[]; chon: number };
export declare function kiemBoc(
  boc: unknown,
  opts?: { phienBan?: '1' | '1.1' },
): { loi: string[]; duDuLieu: boolean };
export declare function gioDaiDien(i: number): number;
export declare const CHI: string[];
export declare const LOAI_SU_KIEN: string[];
export declare const NGUONG: { suKien: number; giaiDoan: number };
