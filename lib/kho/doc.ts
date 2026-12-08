// lib/kho/doc.ts — lớp ĐỌC của thư viện người nổi tiếng (chỉ phía server).
// Mỗi trang người = 2 GET song song: `celeb_births` (hàng gốc) + `kho_ho_so` (sự kiện/Wikidata/giờ ước, migration-kho-ho-so.sql).
// Mọi GET `cache:'no-store'` (Next bọc fetch toàn cục — luật đã cắn 3 lần, `npm run check:nostore`).
// Lỗi DB ⇒ ném `KhoDbLoi` (KHÔNG trả null): route trả 503 không cache, để một trang thiếu dữ liệu không bị CDN giữ 7 ngày.
import { getConfigValue } from '@/lib/config/appConfig';
import { khoQid } from './slug.mjs';
import { KhoThieuAnSao, type AnSao } from './lich.mjs';

export class KhoDbLoi extends Error {}

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_KEY;

export interface KhoHang {
  qid: string;
  name: string;
  occupation: string | null;
  country: string | null;
  birth_date: string;
  birth_time: string | null;
  rodden: string | null;
  gender: 'nam' | 'nu' | null;
  fame_score: number | null;
  image_file: string | null;
  wiki_url: string | null;
}
export interface KhoHoSoDb {
  qid: string;
  t0: unknown[] | null;
  m3: unknown[] | null;
  wd: Record<string, [string, string, number, number][]> | null;
  /** Giờ an sao do hororacle giao (lib/kho/lich.mjs): lá số dựng từ đây, KHÔNG từ birth_date/birth_time. */
  nguon: 'adb' | 'doan' | null;
  ngay_an_sao: string | null;
  gio_vn: string | null;
  gio_idx: number | null;
  menh: string | null;
  cuc: string | null;
  than: string | null;
  boc: { nguon: { lang?: string; title?: string } | null; su_kien: unknown[]; t0x?: unknown[]; duDuLieu?: boolean; chon?: number; from: string } | null;
}

const COLS = 'qid,name,occupation,country,birth_date,birth_time,rodden,gender,fame_score,image_file,wiki_url';

async function rest<T>(table: string, query: Record<string, string>): Promise<T[]> {
  if (!URL_ || !KEY) throw new KhoDbLoi('thiếu SUPABASE_URL / SUPABASE_SERVICE_KEY');
  const res = await fetch(`${URL_}/rest/v1/${table}?${new URLSearchParams(query).toString()}`, {
    cache: 'no-store',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  });
  // Chỉ mã trạng thái, không bao giờ in khoá.
  if (!res.ok) throw new KhoDbLoi(`${table} -> ${res.status}`);
  return (await res.json()) as T[];
}

/** Hàng gốc + hồ sơ của một người theo slug `<tên>-q<qid>`. `null` = không có người này (hoặc `blocked`). Ném `KhoDbLoi`. */
export async function docNguoi(slug: string): Promise<{ hang: KhoHang; hoSo: KhoHoSoDb | null } | null> {
  const qid = khoQid(slug);
  if (!qid) return null;
  const [hang, hoSo] = await Promise.all([
    rest<KhoHang>('celeb_births', { select: COLS, qid: `eq.${qid}`, blocked: 'eq.false', limit: '1' }),
    rest<KhoHoSoDb>('kho_ho_so', { select: 'qid,t0,m3,wd,nguon,ngay_an_sao,gio_vn,gio_idx,menh,cuc,than,boc', qid: `eq.${qid}`, limit: '1' }),
  ]);
  if (!hang[0]) return null;
  return { hang: hang[0], hoSo: hoSo[0] ?? null };
}

/** Bản ghi giờ an sao của hồ sơ, hoặc ném `KhoThieuAnSao` (route ⇒ 503): chưa nạp `gio-an-sao` thì KHÔNG dựng lá số từ birth_time. */
export function anSaoCua(hoSo: KhoHoSoDb | null): AnSao {
  if (!hoSo || !hoSo.nguon || !hoSo.ngay_an_sao || hoSo.gio_idx == null) throw new KhoThieuAnSao('kho_ho_so chưa có giờ an sao');
  return { nguon: hoSo.nguon, ngay_an_sao: hoSo.ngay_an_sao, gio_vn: hoSo.gio_vn, gio_idx: hoSo.gio_idx };
}

/**
 * Công tắc `app_config['kho.trang']`: THIẾU KHOÁ = TẮT ⇒ route chạy đường cũ nguyên văn (docs/luat/thu-vien-nguoi-noi-tieng.md §5.4).
 * Chỉ `true` (hoặc 'on') mới bật. Đọc TTL 30 s như các công tắc khác; lỗi đọc ⇒ TẮT (giữ trang cũ, an toàn hơn).
 */
let flag: { at: number; on: boolean } | null = null;
export async function khoTrangBat(): Promise<boolean> {
  if (flag && Date.now() - flag.at < 30_000) return flag.on;
  const v = await getConfigValue<unknown>('kho.trang', false);
  const on = v === true || v === 'on' || v === 'true';
  flag = { at: Date.now(), on };
  return on;
}
