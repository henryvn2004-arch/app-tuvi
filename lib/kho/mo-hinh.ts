// lib/kho/mo-hinh.ts — dựng MÔ HÌNH trang của một người trong kho từ (hàng celeb_births, hàng kho_ho_so). Không HTML, không mạng.
// Cùng logic hororacle `lib/kho.ts build()` nhưng lá số lấy từ bản ghi giờ an sao (lich.mjs): lá số vẽ, bảng đại vận, 23 chương dùng
// MỘT bản ghi. Mọi con số tử vi là của engine; văn là của bộ ghép; sự kiện đời thật là dữ liệu có nguồn (tầng 0 / Wikidata / bóc Wikipedia).
import type { KhoHang, KhoHoSoDb } from './doc';
import { anSaoTu, chartInput, mucCua, type AnSao } from './lich.mjs';
import { mergeEvents, type RawEvent, type SuKien } from './doi-chieu';
import { ngheTieuBieu, viecKhongNam, type WdClaims, type WdFact } from './wd.mjs';
import { khoSlug } from './slug.mjs';
import { engineKho, soanThuVien, type BaiLuan } from './soan';
import { bangGioDoan, type BangGio } from './bang-gio';

export const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
/** Người không giờ chỉ được index khi có đủ sự kiện (hororacle KHO_CONFIG.estimatedIndexMinEvents). */
export const NGUONG_INDEX_SU_KIEN = 5;

export type Hang = 'tot' | 'vua' | 'xau' | 'na';
export interface DaiVanSo {
  thuTu: number;
  cung: string;
  diaChi: string;
  tuoiTu: number;
  tuoiDen: number;
  namTu: number;
  namDen: number;
  diem: number | null;
  hang: Hang;
}

export interface MoHinh {
  slug: string;
  qid: string;
  muc: 'nghiem-chung' | 'xac-dinh-gio-sinh';
  ten: string;
  nghe: string;
  gender: 'nam' | 'nu';
  an: AnSao;
  /** Ngày sinh ghi nhận (ISO) và giờ địa phương HH:MM của người có giờ ghi nhận (adb); doan: rỗng. */
  ngaySinh: string;
  gioDiaPhuong: string;
  /** Canh dùng an sao (tên) và, với adb, giờ VN dùng an sao. */
  canh: string;
  gioVn: string;
  ngayAnSao: string;
  daiVan: DaiVanSo[];
  bai: BaiLuan;
  /** Bảng 12 canh giờ (CHỈ hạng doan, và chỉ khi tái lập được giờ đã chọn) — null = không hiện. */
  bangGio: BangGio | null;
  events: SuKien[];
  facts: Record<string, WdFact[]>;
  wiki: { lang: string; title: string } | null;
  /** Năm mất (từ sự kiện qua đời) hoặc null = coi như còn sống (đánh dấu đại vận hiện tại). */
  namMat: number | null;
  nSuKien: number;
  indexable: boolean;
  anhFile: string | null;
  anhUrl: string | null;
  wikiUrl: string | null;
  fame: number;
}

const HANG: Record<string, Hang> = { '🟢': 'tot', '🟡': 'vua', '🔴': 'xau' };

interface DaiVanRaw {
  cungIdx: number;
  diaChi: string;
  tuoiStart: number;
  tuoiEnd: number;
  scoring?: { tong: number; flag: string };
}

/** Các đại vận có điểm của lá số (cùng cách hororacle `soFromChart`). */
function daiVanCua(an: AnSao, gender: 'nam' | 'nu'): DaiVanSo[] {
  const ch = engineKho().computeChart(chartInput(an, gender));
  ch.text(); // formatter điền điểm cung/đại vận (như xacDinhGio)
  const ls = ch.ls as unknown as { palaces: { cungName: string }[]; daiVans?: DaiVanRaw[] };
  const nam = ch.amLich.year;
  return (ls.daiVans ?? [])
    .filter((v) => v.scoring)
    .map((v, i) => ({
      thuTu: i + 1,
      cung: ls.palaces[v.cungIdx].cungName,
      diaChi: v.diaChi,
      tuoiTu: v.tuoiStart,
      tuoiDen: v.tuoiEnd,
      namTu: nam + v.tuoiStart - 1,
      namDen: nam + v.tuoiEnd - 1,
      diem: v.scoring!.tong,
      hang: HANG[v.scoring!.flag] ?? 'na',
    }));
}

export function dungMoHinh(hang: KhoHang, hoSo: KhoHoSoDb | null, namXem: number): MoHinh {
  const an = anSaoTu(hoSo); // ném KhoThieuAnSao nếu chưa nạp
  const gender: 'nam' | 'nu' = hang.gender === 'nu' ? 'nu' : 'nam';
  const wd = (hoSo?.wd ?? {}) as WdClaims;
  const boc = hoSo?.boc ?? null;
  // Tầng 0: người của thư viện cũ (boc.from='p4') dùng t0x (tầng 0 thư viện + anh chị em) như trang cũ của hororacle — KHÔNG cộng
  // với t0 của kho (hai bản cùng một nguồn, `mergeEvents` không gộp tầng 0 với nhau ⇒ trùng).
  const t0 = ((boc?.from === 'p4' ? boc.t0x : hoSo?.t0) ?? []) as RawEvent[];
  const m3 = (hoSo?.m3 ?? []) as RawEvent[];
  const haiku = [...((boc?.su_kien ?? []) as RawEvent[]), ...m3];
  const events = mergeEvents(haiku, t0, null);
  const slug = khoSlug(hang.name, hang.qid);
  const muc = mucCua(an);
  const texts = events.flatMap((e) => [e.vi ?? '', e.en]);
  return {
    slug,
    qid: hang.qid,
    muc,
    ten: hang.name,
    nghe: ngheTieuBieu(hang.occupation || '', wd),
    gender,
    an,
    ngaySinh: hang.birth_date,
    gioDiaPhuong: an.nguon === 'adb' && hang.birth_time ? hang.birth_time.slice(0, 5) : '',
    canh: CHI[an.gio_idx],
    gioVn: an.nguon === 'adb' ? (an.gio_vn ?? '') : '',
    ngayAnSao: an.ngay_an_sao,
    daiVan: daiVanCua(an, gender),
    bai: soanThuVien(an, gender, namXem),
    bangGio:
      an.nguon === 'doan'
        ? bangGioDoan({ qid: hang.qid, ngay: an.ngay_an_sao, gender, gioIdx: an.gio_idx, events: [...t0, ...m3], wd })
        : null,
    events,
    facts: viecKhongNam(wd, texts) as Record<string, WdFact[]>,
    wiki: boc?.nguon?.lang && boc.nguon.title ? { lang: boc.nguon.lang, title: boc.nguon.title } : null,
    namMat: events.find((e) => e.loai === 'qua_doi')?.nam ?? null,
    nSuKien: t0.length,
    // Người có tên là qid trần thì không index (không có tiêu đề đáng xếp hạng).
    indexable:
      !/^Q\d+$/.test(hang.name) && (muc === 'nghiem-chung' || !!boc?.duDuLieu || t0.length >= NGUONG_INDEX_SU_KIEN),
    anhFile: hang.image_file,
    anhUrl: hang.image_url,
    wikiUrl: hang.wiki_url,
    fame: hang.fame_score ?? 0,
  };
}
