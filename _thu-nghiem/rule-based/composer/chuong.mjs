// ============================================================
// composer/chuong.mjs — khung 24 CHƯƠNG của báo cáo.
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
//   24       năm xem
// ============================================================
export const PHAN_LABELS = {
  1: 'Tổng Quan',
  2: 'Cung Mệnh',
  3: 'Tâm Tính',
  4: 'Học Vấn',
  5: 'Phụ Mẫu',
  6: 'Phúc Đức',
  7: 'Điền Trạch',
  8: 'Quan Lộc',
  9: 'Nô Bộc',
  10: 'Thiên Di',
  11: 'Tật Ách',
  12: 'Tài Bạch',
  13: 'Tử Tức',
  14: 'Phu Thê',
  15: 'Huynh Đệ',
  16: 'Đại Vận',
  17: 'Tiểu Hạn',
  18: 'Lưu Niên',
  19: 'Cách Cục',
  20: 'Sự Nghiệp',
  21: 'Tình Cảm',
  22: 'Sức Khoẻ',
  23: 'Tài Lộc',
  24: 'Vận Mệnh',
};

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

/** Khung 24 chương (chưa có nội dung). `namXem` và danh sách đại vận để đặt tên. */
export function khungChuong(namXem, daiVans) {
  const ch = [{ n: 1, key: 'tong-quan', title: PHAN_LABELS[1] }];
  CUNG_NHAN.forEach(([ten, nhan, slug], i) => {
    ch.push({ n: 2 + i, key: `cung-${slug}`, title: PHAN_LABELS[nhan], cung: ten });
  });
  ch.push({ n: 14, key: 'tong-quan-dai-van', title: `Tổng Quan ${PHAN_LABELS[16]}` });
  daiVans.forEach((dv, i) => {
    ch.push({
      n: 15 + i,
      key: `dai-van-${i + 1}`,
      title: `${PHAN_LABELS[16]} ${i + 1} · ${dv.tuoiStart}–${dv.tuoiEnd} tuổi`,
    });
  });
  ch.push({ n: 24, key: 'nam-xem', title: `${PHAN_LABELS[18]} ${namXem}` });
  return ch;
}

/** Ghép các chương thành MỘT file Markdown. */
export function chuongRaMarkdown(meta, chapters) {
  const out = [`# ${meta.tieu_de}`];
  for (const c of chapters) out.push(`\n## ${c.n}. ${c.title}\n\n${c.markdown}`);
  return out.join('\n') + '\n';
}
