export declare const GIO_HOURS: number[];
export declare const CHI: string[];
export declare const MIN_YEAR: number;
export declare const MAX_YEAR: number;
export declare class ChartError extends Error {
  code: 'INVALID_INPUT' | 'OUT_OF_RANGE' | 'ENGINE';
  constructor(code: 'INVALID_INPUT' | 'OUT_OF_RANGE' | 'ENGINE', message: string);
}
export declare function currentNamXem(): number;

export interface ChartInput {
  y: number;
  m: number;
  d: number;
  hour: number;
  minute?: number;
  gender: 'nam' | 'nu';
  country?: string;
  tz?: string;
  namXem?: number;
  /** Read `hour` as recorded: no time-zone conversion, Vietnamese lunar calendar (famous-people library). */
  asRecorded?: boolean;
}
export type Lich = 'vn' | 'cn' | 'kr' | 'jp';
export interface Palace {
  cungName: string;
  diaChi: string;
  isMenh?: boolean;
  isThan?: boolean;
  majorStars?: { ten?: string; brightness?: string; hoa?: string }[];
  stars?: { ten?: string; nhom?: string; brightness?: string; hoa?: string }[];
  [k: string]: unknown;
}
export interface LaSo {
  palaces: Palace[];
  daiVans?: { scoring?: unknown; [k: string]: unknown }[];
  canChiNam?: string;
  cuc?: string;
  napAm?: string;
  [k: string]: unknown;
}
export interface Chart {
  ls: LaSo;
  /** lunar year-month-day-hourIdx-gender-calendar */
  key: string;
  /** The input as composer/ wants it. */
  birth: {
    day: number;
    month: number;
    year: number;
    hour: number;
    minute: number;
    gender: 'nam' | 'nu';
    country: string;
    tz: string | null;
  };
  lich: Lich;
  gioIdx: number;
  gioChi: string;
  amLich: { day: number; month: number; year: number };
  canChi: { year: string; day: string; hour: string };
  /** 'dương' | 'âm' of the birth year's stem (center of the chart: Dương Nam / Âm Nữ...). */
  amDuongNam?: string;
  text: () => string;
}
export interface NoiSinhApi {
  NUOC: [string, string, [string, string][] | null][];
  vungCuaNuoc: (code: string) => [string, string][];
  lichCuaNoiSinh: (code: string) => Lich;
  quyDoi: (
    b: { ngay: number; thang: number; nam: number; gio?: number; phut?: number },
    code: string,
    tz?: string,
  ) => { ngay: number; thang: number; nam: number; gio: number; phut: number; lich: Lich };
}
export interface Engine {
  computeChart: (inp: ChartInput) => Chart;
  E: Record<string, any>;
  VnTimezone: any;
  NoiSinh: any;
  starNames: string[];
  noiSinh: NoiSinhApi;
  vnTimezone: { hourMinToGioIdx: (h: number, m: number) => number };
  amDuong: unknown;
  formatLaSoV2: (ls: unknown) => string;
}
export declare function createEngine(dir: string | Record<string, string>): Engine;
