import type { ChartInput } from '../composer/vendor/lib/engine-core.mjs';

export declare class KhoThieuNoiSinh extends Error {}
export interface NoiSinhKho {
  iso: string;
  tz?: string;
}
export interface NguoiSinh {
  birth_date: string;
  gender: 'nam' | 'nu' | null;
  birth_time: string | null;
  noi?: NoiSinhKho | null;
}
export declare const coGioSinh: (r: Pick<NguoiSinh, 'birth_time'>) => boolean;
export declare function noiSinhChoEngine(noi: NoiSinhKho | null | undefined): {
  country: string;
  tz?: string;
};
export declare function lichThuVien(r: NguoiSinh): 'vn' | 'cn' | 'kr' | 'jp';
export declare function chartInput(r: NguoiSinh, hour: number, minute?: number): ChartInput;
export declare function birthChoComposer(
  r: NguoiSinh,
  hour: number,
  minute?: number
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  gender: 'nam' | 'nu';
  country?: string;
  tz?: string;
  asRecorded?: boolean;
};
