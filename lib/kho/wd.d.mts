export type WdClaims = Record<string, [string, string, number, number][]>;
export type WdFact = { key: string; names?: string[]; extra?: number; n?: number };
export declare function netTuWd(c: WdClaims): Record<string, number | string>;
export declare function ngheTieuBieu(current: string, c: WdClaims): string;
export declare function viecKhongNam(c: WdClaims, texts: string[]): Record<string, WdFact[]>;
