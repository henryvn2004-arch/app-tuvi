import type { ChartInput, Engine } from '../composer/vendor/lib/engine-core.mjs';

export interface NguoiSinh {
  birth_date: string;
  gender: 'nam' | 'nu' | null;
  country: string | null;
}
export declare const maLichNuoc: (country: string | null | undefined) => string | null;
export declare const lichThuVien: (country: string | null | undefined) => 'vn' | 'cn' | 'kr' | 'jp';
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
  asRecorded?: boolean;
};
export declare function engineTheoNoiSinh<E extends Pick<Engine, 'computeChart'>>(
  engine: E,
  country: string | null | undefined
): E;
