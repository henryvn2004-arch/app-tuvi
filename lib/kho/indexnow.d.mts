export declare const BASE: string;
export declare const HASH_KHO: string;
export declare const TRAN_GIAO_THUC: number;
export declare const MAC_DINH_MOI_LUOT: number;
export declare function khoUrls(buf?: Buffer): string[];
export declare function docCauHinhKho(raw: unknown): { enabled: boolean; maxPerRun: number };
export declare function chonLo(urls: string[], daGui: Set<string>, max: number): string[];
export declare const duongDichChoPhep: (khoBat: boolean) => boolean;
