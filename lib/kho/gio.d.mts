import type { GioKetQua } from '../composer/vendor/composer/xac-dinh-gio.mjs';
export declare function bocTang0(
  events: unknown[],
  net?: object,
): {
  slug: string;
  su_kien: unknown[];
  giai_doan: [];
  net: object;
};
export declare function gioUoc(
  engine: unknown,
  o: { qid: string; ngay: string; gioiTinh: 'nam' | 'nu'; events: unknown[]; net?: object },
): { gio: GioKetQua[]; chon: number };
export declare function fnv1a(s: string): number;
export declare function chonHoa(
  gio: { i: number; tong: number; tyLe: { namMoc: number | null; daiVan: number | null } }[],
  qid: string,
): number;
export declare function gioHoa<
  T extends { i: number; tong: number; tyLe: { namMoc: number | null; daiVan: number | null } },
>(gio: T[]): T[];
