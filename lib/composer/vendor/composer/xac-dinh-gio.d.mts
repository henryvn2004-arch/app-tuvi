// Minimal types for composer/xac-dinh-gio.mjs (plain ESM).
export interface GioKetQua {
  i: number;
  chi: string;
  menh: string;
  banMenh: { ketLuan: string }[];
  daiVan: { ketLuan: string }[];
  namMoc: { ketLuan: string }[];
  tyLe: { banMenh: number | null; daiVan: number | null; namMoc: number | null };
  tong: number;
}
export declare const CHI: string[];
export declare const gioDaiDien: (i: number) => number;
export declare function xacDinhGio(
  engine: unknown,
  o: { ngay: string; gioiTinh: 'nam' | 'nu'; boc: unknown; namXem?: number },
): { gio: GioKetQua[]; chon: number };
