import type { ChartInput, Engine } from '../composer/vendor/lib/engine-core.mjs';

export declare class KhoThieuNoiSinh extends Error {}
export interface NoiSinhKho {
  iso: string;
  tz?: string;
}
export type ChienLuoc = 'muoi-nuoc' | 'as-recorded' | 'noi-sinh';
export declare const CHIEN_LUOC: readonly ChienLuoc[];
export declare const CHIEN_LUOC_MAC_DINH: ChienLuoc;
export declare const maLichNuoc: (country: string | null | undefined) => string | null;
export interface NguoiSinh {
  country?: string | null;
  birth_date: string;
  gender: 'nam' | 'nu' | null;
  birth_time?: string | null;
  noi?: NoiSinhKho | null;
}
export declare const coGioSinh: (r: Pick<NguoiSinh, 'birth_time'>) => boolean;
export declare function noiSinhChoEngine(noi: NoiSinhKho | null | undefined): {
  country: string;
  tz?: string;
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
  tz?: string;
  asRecorded?: boolean;
};
