import type { ChartInput, Engine } from '../composer/vendor/lib/engine-core.mjs';

export type ChienLuoc = 'muoi-nuoc' | 'as-recorded' | 'tz-off';
export declare const CHIEN_LUOC: readonly ChienLuoc[];
export declare const CHIEN_LUOC_MAC_DINH: ChienLuoc;
export declare const maLichNuoc: (country: string | null | undefined) => string | null;
export interface NguoiSinh {
  country?: string | null;
  birth_date: string;
  gender: 'nam' | 'nu' | null;
  birth_time?: string | null;
  /** Phút, dương = đông UTC (ADB). */
  birth_tz_off?: number | null;
  rodden?: string | null;
}
export declare const dungGioGhiNhan: (r: NguoiSinh) => boolean;
export declare function gioVnTuTzOff(r: NguoiSinh & { birth_time: string; birth_tz_off: number }): {
  y: number;
  m: number;
  d: number;
  hour: number;
  minute: number;
};
export declare function lichThuVien(r: NguoiSinh, chienLuoc?: ChienLuoc): 'vn' | 'cn' | 'kr' | 'jp';
export declare function chartInput(
  r: NguoiSinh,
  hour: number,
  minute?: number,
  chienLuoc?: ChienLuoc
): ChartInput;
export declare function engineTheoQuyUoc<E extends Pick<Engine, 'computeChart'>>(
  engine: E,
  r: NguoiSinh,
  chienLuoc?: ChienLuoc
): E;
export declare function birthChoComposer(
  r: NguoiSinh,
  hour: number,
  minute?: number,
  chienLuoc?: ChienLuoc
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
