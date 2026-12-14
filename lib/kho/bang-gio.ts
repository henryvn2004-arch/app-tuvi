// lib/kho/bang-gio.ts — bảng 12 canh giờ của người HẠNG `doan` (giờ sinh không công bố): điểm đối chiếu với đời thật của từng giờ.
// Số là của engine (`xacDinhGio` của bộ ghép vendor, cùng hàm hororacle `gioDoanOf` gọi) chấm trên sự kiện ĐÃ LƯU trong `kho_ho_so` — 0 token,
// không công thức mới. Giờ ĐƯỢC CHỌN lấy từ bản ghi giờ an sao (`an.gio_idx`, hororacle giao), không tự chọn lại: bảng chỉ được hiện khi
// chấm lại bằng engine này RA ĐÚNG giờ đó (`chonHoa === gio_idx`); lệch (engine trôi, hoặc người cũ thiếu giai đoạn/net của bản bóc mà
// trang không lưu) thì BỎ bảng — ẩn còn hơn hiện bảng có đỉnh ≠ giờ đã chọn. KHÔNG đụng birth_time.
import { xacDinhGio, CHI } from '../composer/vendor/composer/xac-dinh-gio.mjs';
import { bocTang0, chonHoa, gioHoa } from './gio.mjs';
import { netTuWd, type WdClaims } from './wd.mjs';
import { engineKho } from './soan';

export interface DongGio {
  i: number;
  chi: string;
  diem: number;
  lyDo: string;
  menh: string;
}
export interface BangGio {
  /** Chỉ số canh được chọn (0..11) — bằng `gio_idx` của bản ghi. */
  chon: number;
  dong: DongGio[];
  /** Câu giải thích (giờ được chọn / các giờ hoà). */
  giaiThich: string;
}

type Ket = { ketLuan: string }[];
const dem = (rows: Ket) => {
  const n = rows.filter((x) => x.ketLuan !== 'chua-kiem-chung').length;
  return { k: rows.filter((x) => x.ketLuan === 'khop').length, n };
};
/** "năm mốc 3/5, đại vận 2/4" — những bảng có mục để chấm; trống nếu không có bảng nào. */
const lyDoCua = (g: { namMoc: Ket; daiVan: Ket; banMenh: Ket }) =>
  (
    [
      ['năm mốc', dem(g.namMoc)],
      ['đại vận', dem(g.daiVan)],
      ['bản mệnh', dem(g.banMenh)],
    ] as const
  )
    .filter(([, x]) => x.n > 0)
    .map(([l, x]) => `${l} ${x.k}/${x.n}`)
    .join(', ');

/**
 * Bảng 12 giờ của một người `doan`. `events` = tầng 0 + M3 thô (RawEvent); `wd` = Wikidata của người đó.
 * Trả `null` khi: chưa có sự kiện nào để chấm (12 hàng đều 0 không có lý do) hoặc bảng không tái lập được `gioIdx` đã chọn.
 */
export function bangGioDoan(o: {
  qid: string;
  ngay: string;
  gender: 'nam' | 'nu';
  gioIdx: number;
  events: unknown[];
  wd: WdClaims;
}): BangGio | null {
  const boc = bocTang0(o.events, netTuWd(o.wd));
  if (!boc.su_kien.length && !Object.keys(boc.net).length) return null;
  const kq = xacDinhGio(engineKho(), { ngay: o.ngay, gioiTinh: o.gender, boc });
  if (chonHoa(kq.gio, o.qid) !== o.gioIdx) return null;
  const ten = CHI[o.gioIdx];
  const hoa = gioHoa(kq.gio).map((g) => CHI[g.i]);
  const best = kq.gio[o.gioIdx];
  const lyBest = lyDoCua(best);
  const dau = 'Giờ này được chọn qua đối chiếu với cuộc đời, không phải giờ khai sinh.';
  const giaiThich =
    hoa.length > 1
      ? `${hoa.length <= 3 ? `Giờ ${hoa.slice(0, -1).join(', ')} và ${hoa.at(-1)}` : `${hoa.length} giờ`} cùng khớp cao nhất${lyBest ? ` (${lyBest})` : ''}; hệ thống chọn giờ ${ten}. ${dau}`
      : `Giờ ${ten} khớp nhất với cuộc đời${lyBest ? ` (${lyBest})` : ''}. ${dau}`;
  return {
    chon: o.gioIdx,
    giaiThich,
    dong: kq.gio.map((g) => ({
      i: g.i,
      chi: CHI[g.i],
      diem: g.tong,
      lyDo: lyDoCua(g),
      menh: `Mệnh ${g.menh.replace(' · ', ': ')}`,
    })),
  };
}
