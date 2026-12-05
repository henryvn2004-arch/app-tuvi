// lib/nghiem-chung/du-lieu.ts
// ============================================================
// Hồ sơ Nghiệm Chứng dạng DỮ LIỆU (JSON) cho site khác đọc — Hororacle (hororacle.com) hiển thị lại
// đúng nội dung trang /nghiem-chung/<slug> và /xac-dinh-gio-sinh/<slug> mà KHÔNG chép code engine sang.
//
// 🔴 Một nguồn: số tử vi lấy từ CHÍNH các hàm trang dùng (luanGiaiTool, vanHanTool, engine-ref.ts),
// bảng khớp/trượt đếm bằng `dem()`. Sửa engine hay hồ sơ ở đây ⇒ site kia tự nhận, không sửa tay hai nơi.
// Chỉ bản tiếng Việt (chữ engine + văn xuôi gốc); dịch là việc của bên hiển thị.
// Hợp đồng additive-only: thêm trường được, đổi/bỏ trường thì tăng `v`.
// ============================================================
import { luanGiaiTool } from '@/lib/mcp/tools/luan-giai';
import { vanHanTool } from '@/lib/mcp/tools/van-han';
import { CHI_NAMES, parseGioSinh } from '@/lib/mcp/tools/_shared';
import { dem, type BangDem, type HoSoNghiemChung } from '@/lib/nghiem-chung';
import { taiHoSo, danhMuc } from '@/lib/nghiem-chung/store';
import { NOI_BO, banKeLaSo, banKeNam, bangTra } from '@/lib/nghiem-chung/engine-ref';
import { dienSoHoSo } from '@/lib/nghiem-chung/so-engine';

interface Sao {
  ten: string;
  sang?: string;
  hoa?: string;
}
type Hang = 'tot' | 'vua' | 'xau' | 'na';

export interface DaiVanSo {
  thuTu: number;
  cung: string;
  diaChi: string;
  tuoiTu: number;
  tuoiDen: number;
  namTu: number;
  namDen: number;
  diem: number | null;
  /** Hạng của engine: tot (🟢) · vua (🟡) · xau (🔴) · na (chưa chấm). */
  hang: Hang;
  chinhTinh: Sao[];
}

export interface DuLieuHoSo {
  v: 1;
  slug: string;
  muc: 'nghiem-chung' | 'xac-dinh-gio-sinh';
  /** Cờ mở index (manifest), như thẻ robots của trang. */
  indexed: boolean;
  /** Hồ sơ biên tập (tiếng Việt); mã số engine trong văn (`{DV4.diem}`) đã được điền bằng số engine hiện hành. */
  hoSo: HoSoNghiemChung;
  /** Bảng đếm khớp/trượt — nguồn của "x% khớp" trên trang. */
  dem: { banMenh: BangDem; daiVan: BangDem; namMoc: BangDem };
  laSo: {
    canChiNam: string;
    cuc: string;
    napAm: string;
    /** Giờ sinh theo chi (giờ engine). */
    gioChi: string;
    menh: { diaChi: string; chinhTinh: Sao[]; diem: number | null };
    than: { cung: string; diaChi: string } | null;
    cung: { ten: string; diaChi: string; diem: number | null; chinhTinh: Sao[]; isThan: boolean }[];
    /** Cung mạnh / yếu nhất theo điểm (engine xếp, 3 mỗi bên). */
    manh: { ten: string; diaChi: string; diem: number }[];
    yeu: { ten: string; diaChi: string; diem: number }[];
  };
  /** Mọi đại vận có điểm (bảng 2 tra theo `hoSo.daiVan[].thuTu`). */
  daiVan: DaiVanSo[];
  /** Lưu niên của từng năm trong `hoSo.namMoc`, cùng thứ tự; null khi engine không tính được năm đó. */
  namMoc: ({
    nam: number;
    canChi: string;
    tuoiMu: number;
    luuThaiTue: { cung: string | null; diaChi: string | null } | null;
    tieuHan: { cung: string | null; diaChi: string | null } | null;
    luuTuHoa: { hoa: string; sao: string; cung: string | null }[];
  } | null)[];
  /** Nguyên văn câu engine cho mọi mã `laSoRef` mà hồ sơ dùng ("Lá số gốc: …"). */
  laSoGoc: Record<string, string>;
  /** Giờ sinh sát ranh giới: lá số với giờ thay thế, cho bảng so hai cách đọc. */
  gioRanhGioi: { menh: { diaChi: string; chinhTinh: Sao[] }; daiVan: DaiVanSo[] } | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const HANG: Record<string, Hang> = { '🟢': 'tot', '🟡': 'vua', '🔴': 'xau' };

async function luanGiai(h: HoSoNghiemChung, gio: number): Promise<Any | null> {
  const r = (await luanGiaiTool.run({ ngay_duong: h.sinh.ngay, gio_sinh: gio, gioi_tinh: h.gioiTinh }, NOI_BO)) as Any;
  return r && !r.error ? r : null;
}

function daiVanSo(ls: Any, namSinh: number): DaiVanSo[] {
  return (ls.dai_van as Any[])
    .filter((d) => d.diem != null)
    .map((d) => ({
      thuTu: d.thu_tu,
      cung: d.cung,
      diaChi: d.dia_chi,
      tuoiTu: d.tuoi_tu,
      tuoiDen: d.tuoi_den,
      namTu: namSinh + d.tuoi_tu - 1,
      namDen: namSinh + d.tuoi_den - 1,
      diem: d.diem,
      hang: HANG[d.flag] || (d.diem == null ? 'na' : 'vua'),
      chinhTinh: d.chinh_tinh || [],
    }));
}

/** null = không có hồ sơ (hoặc engine không lập được lá số). */
export async function duLieuHoSo(slug: string): Promise<DuLieuHoSo | null> {
  const hGoc = await taiHoSo(slug);
  if (!hGoc) return null;
  const ls = await luanGiai(hGoc, hGoc.sinh.gioEngine);
  if (!ls) return null;
  // Mã số engine trong văn ({DV4.diem}…) điền như trang (dấu phẩy thập phân) — site đọc API không phải biết mã.
  const h = await dienSoHoSo(
    hGoc,
    (g) => (g === hGoc.sinh.gioEngine ? Promise.resolve(ls) : luanGiai(hGoc, g)),
    (d) => (d == null ? '—' : String(d).replace('.', ',')),
  );
  const namSinh = Number(h.sinh.ngay.slice(0, 4));
  const indexed = h.indexed !== false || !!(await danhMuc()).find((x) => x.slug === h.slug)?.indexed;
  const than = (ls.cung as Any[]).find((c) => c.is_than);

  const vans = await Promise.all(
    h.namMoc.map(async (n) => {
      const v = (await vanHanTool.run(
        { ngay_duong: h.sinh.ngay, gio_sinh: h.sinh.gioEngine, gioi_tinh: h.gioiTinh, nam_xem: n.nam },
        NOI_BO,
      )) as Any;
      if (!v || v.error) return null;
      return {
        nam: n.nam,
        canChi: v.can_chi_nam_xem,
        tuoiMu: v.tuoi_mu,
        luuThaiTue: v.luu_thai_tue ? { cung: v.luu_thai_tue.cung ?? null, diaChi: v.luu_thai_tue.dia_chi ?? null } : null,
        tieuHan: v.tieu_han ? { cung: v.tieu_han.cung ?? null, diaChi: v.tieu_han.dia_chi ?? null } : null,
        luuTuHoa: ((v.luu_tu_hoa as Any[]) || []).map((t) => ({ hoa: t.hoa, sao: t.sao, cung: t.cung ?? null })),
      };
    }),
  );

  // Câu engine nguyên văn cho các mã laSoRef — cùng bảng tra trang dùng.
  const refs = [...h.banMenh, ...h.daiVan, ...h.namMoc].flatMap((r) => r.laSoRef || []);
  const laSoGoc: Record<string, string> = {};
  if (refs.length) {
    const ke = await banKeLaSo(h.sinh.ngay, h.sinh.gioEngine, h.gioiTinh);
    if (ke) {
      const tra = bangTra(ke, await Promise.all(h.namMoc.map((n) => banKeNam(h.sinh.ngay, h.sinh.gioEngine, h.gioiTinh, n.nam))));
      for (const r of refs) {
        const t = tra.get(r);
        if (t) laSoGoc[r] = t;
      }
    }
  }

  let gioRanhGioi: DuLieuHoSo['gioRanhGioi'] = null;
  if (h.gioRanhGioi) {
    const lsB = await luanGiai(h, h.gioRanhGioi.gioThay);
    if (lsB)
      gioRanhGioi = {
        menh: { diaChi: lsB.tong_quan.menh.dia_chi, chinhTinh: lsB.tong_quan.menh.chinh_tinh || [] },
        daiVan: daiVanSo(lsB, namSinh),
      };
  }

  const xep = (a: Any[]) => (a || []).map((c) => ({ ten: c.ten, diaChi: c.dia_chi, diem: c.diem }));
  return {
    v: 1,
    slug: h.slug,
    muc: h.gioDoan ? 'xac-dinh-gio-sinh' : 'nghiem-chung',
    indexed,
    hoSo: h,
    dem: { banMenh: dem(h.banMenh), daiVan: dem(h.daiVan), namMoc: dem(h.namMoc) },
    laSo: {
      canChiNam: ls.tong_quan.can_chi_nam,
      cuc: ls.tong_quan.cuc,
      napAm: ls.tong_quan.nap_am,
      gioChi: CHI_NAMES[parseGioSinh(h.sinh.gioEngine)],
      menh: { diaChi: ls.tong_quan.menh.dia_chi, chinhTinh: ls.tong_quan.menh.chinh_tinh || [], diem: ls.tong_quan.menh.diem ?? null },
      than: than ? { cung: than.ten, diaChi: than.dia_chi } : null,
      cung: (ls.cung as Any[]).map((c) => ({
        ten: c.ten,
        diaChi: c.dia_chi,
        diem: c.diem ?? null,
        chinhTinh: c.chinh_tinh || [],
        isThan: !!c.is_than,
      })),
      manh: xep(ls.diem_manh),
      yeu: xep(ls.diem_yeu),
    },
    daiVan: daiVanSo(ls, namSinh),
    namMoc: vans,
    laSoGoc,
    gioRanhGioi,
  };
}
