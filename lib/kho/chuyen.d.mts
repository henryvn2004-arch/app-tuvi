import type { AnSao } from './lich.mjs';

export declare const MUC: readonly ['nghiem-chung', 'xac-dinh-gio-sinh'];
export type Quyet1 =
  { loai: 'kho'; qid: string } | { loai: 'chuyen'; den: string } | { loai: 'khong' };
export type Quyet2 = { loai: 'ok' } | { loai: 'chuyen'; den: string };
export declare function bangSlugCu(): Record<string, [string, 'n' | 'x']>;
export declare function datBangSlugCu(b: Record<string, [string, 'n' | 'x']>): void;
export declare function buoc1(slug: string): Quyet1;
export declare function buoc2(
  slug: string,
  muc: 'nghiem-chung' | 'xac-dinh-gio-sinh',
  row: { qid: string; name: string },
  an: Pick<AnSao, 'nguon'>
): Quyet2;
export declare function duongKhongLocale(path: string): string | null;
