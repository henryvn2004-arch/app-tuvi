import type { ChartInput } from '../composer/vendor/lib/engine-core.mjs';

export declare class KhoThieuAnSao extends Error {}
/** Bản ghi giờ an sao của một người (cột của kho_ho_so). */
export interface AnSao {
  nguon: 'adb' | 'doan';
  /** 'YYYY-MM-DD' — ngày VN dùng an sao (có thể lệch ±1 so với birth_date). */
  ngay_an_sao: string;
  /** 'HH:MM' giờ VN (chỉ dòng adb). */
  gio_vn?: string | null;
  /** 0..11, canh dùng an sao. */
  gio_idx: number;
}
export declare const mucCua: (
  a: Pick<AnSao, 'nguon'> | null | undefined
) => 'nghiem-chung' | 'xac-dinh-gio-sinh';
export declare function gioAnSao(a: AnSao): {
  y: number;
  m: number;
  d: number;
  hour: number;
  minute: number;
};
export declare function chartInput(a: AnSao, gender: 'nam' | 'nu' | null | undefined): ChartInput;
export declare function birthChoComposer(
  a: AnSao,
  gender: 'nam' | 'nu' | null | undefined
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  gender: 'nam' | 'nu';
  asRecorded: true;
};
export declare function anSaoTu(
  hoSo:
    | {
        nguon?: 'adb' | 'doan' | null;
        ngay_an_sao?: string | null;
        gio_vn?: string | null;
        gio_idx?: number | null;
      }
    | null
    | undefined
): AnSao;
