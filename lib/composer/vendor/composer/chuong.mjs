// ============================================================
// composer/chuong.mjs — khung 23 CHƯƠNG của báo cáo.
//
// Thứ tự và tên PORT từ `lib/pdf/phan-labels.ts` (PHAN_LABELS khoá "1".."24"). Repo kia có
// thể không có file đó, nên bản sao nằm ở đây; `kiem.mjs` đọc lại file TS trong repo app-tuvi
// và báo lệch nếu hai bên khác nhau.
//
// Khung:
//   1        Tổng quan
//   2–13     12 cung, đúng thứ tự xuất hiện trong PHAN_LABELS (Mệnh, Phụ Mẫu, Phúc Đức,
//            Điền Trạch, Quan Lộc, Nô Bộc, Thiên Di, Tật Ách, Tài Bạch, Tử Tức, Phu Thê, Huynh Đệ)
//   14       Tổng quan đại vận
//   15–23    9 đại vận
//   (chương 24 năm xem / Lưu Niên đã bỏ khỏi báo cáo, 2026-12-06; nhãn 24 vẫn giữ trong PHAN_LABELS
//   để khớp bản gốc)
// ============================================================
// Bản tiếng Việt nằm ở composer/locale/vi.mjs (bảng chữ khung); các locale khác dùng bảng của chúng.
import { layBang } from './locale/index.mjs';

export const PHAN_LABELS = layBang('vi').chuong;

/** 12 cung theo thứ tự chúng đứng trong PHAN_LABELS → khoá nhãn. */
export const CUNG_NHAN = [
  ['Mệnh', 2, 'menh'],
  ['Phụ Mẫu', 5, 'phu-mau'],
  ['Phúc Đức', 6, 'phuc-duc'],
  ['Điền Trạch', 7, 'dien-trach'],
  ['Quan Lộc', 8, 'quan-loc'],
  ['Nô Bộc', 9, 'no-boc'],
  ['Thiên Di', 10, 'thien-di'],
  ['Tật Ách', 11, 'tat-ach'],
  ['Tài Bạch', 12, 'tai-bach'],
  ['Tử Tức', 13, 'tu-tuc'],
  ['Phu Thê', 14, 'phu-the'],
  ['Huynh Đệ', 15, 'huynh-de'],
];

export const THU_TU_CUNG = CUNG_NHAN.map((x) => x[0]);

/** Khung 23 chương (chưa có nội dung). `namXem` và danh sách đại vận để đặt tên; `locale` chọn bảng tên chương. */
export function khungChuong(namXem, daiVans, locale = 'vi') {
  const L = layBang(locale);
  const ch = [{ n: 1, key: 'tong-quan', title: L.chuong[1] }];
  CUNG_NHAN.forEach(([ten, nhan, slug], i) => {
    ch.push({ n: 2 + i, key: `cung-${slug}`, title: L.chuong[nhan], cung: ten });
  });
  ch.push({ n: 14, key: 'tong-quan-dai-van', title: L.tenTongQuanDaiVan(L.chuong) });
  daiVans.forEach((dv, i) => {
    ch.push({
      n: 15 + i,
      key: `dai-van-${i + 1}`,
      title: L.tenDaiVan(L.chuong, i + 1, dv.tuoiStart - (L.tuoiTru || 0), dv.tuoiEnd - (L.tuoiTru || 0)),
    });
  });
  return ch;
}

/** Ghép các chương thành MỘT file Markdown. */
export function chuongRaMarkdown(meta, chapters) {
  const out = [`# ${meta.tieu_de}`];
  for (const c of chapters) out.push(`\n## ${c.n}. ${c.title}\n\n${c.markdown}`);
  return out.join('\n') + '\n';
}
