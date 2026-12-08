// composer/locale/en.mjs — bảng chữ KHUNG tiếng Anh (bản nháp trạng thái 'nhap': cần người bản ngữ soát).
// Giọng: bản luận gửi riêng một người → "you", câu ngắn, không "the reader". Xem vi.mjs cho ý nghĩa từng trường.
const BANG = {
  ma: 'en',
  trangThai: 'nhap',
  vars: {
    nam: {
      ban: 'you',
      Ban: 'You',
      ban_doi: 'your wife',
      Ban_doi: 'Your wife',
      ban_sh: 'your',
      Ban_sh: 'Your',
    },
    nu: {
      ban: 'you',
      Ban: 'You',
      ban_doi: 'your husband',
      Ban_doi: 'Your husband',
      ban_sh: 'your',
      Ban_sh: 'Your',
    },
  },
  chuong: {
    1: 'Overview',
    2: 'Life Palace',
    3: 'Temperament',
    4: 'Education',
    5: 'Parents',
    6: 'Fortune & Virtue',
    7: 'Property',
    8: 'Career Palace',
    9: 'Friends & Subordinates',
    10: 'Travel & Migration',
    11: 'Health',
    12: 'Wealth',
    13: 'Children',
    14: 'Spouse',
    15: 'Siblings',
    16: 'Decade Cycle',
    17: 'Minor Limit',
    18: 'Annual Flow',
    19: 'Chart Patterns',
    20: 'Career',
    21: 'Relationships',
    22: 'Wellbeing',
    23: 'Money Luck',
    24: 'Destiny',
  },
  tenTongQuanDaiVan: (ch) => `${ch[16]} Overview`,
  tenDaiVan: (ch, i, a, b) => `${ch[16]} ${i} · ages ${a}–${b}`,
  pv: {
    dong_cung: 'right inside the palace',
    xung_chieu: 'shining in from the opposite palace',
    tam_hop: 'through the triangle of supporting palaces',
    hoi_hop: 'through the convergence of palaces',
    giap_cung: 'from the two palaces on either side',
  },
  bac: {
    'Tốt rõ': 'clearly favourable',
    Khá: 'fairly favourable',
    'Trung bình': 'average',
    Yếu: 'weak',
    'Xấu rõ': 'clearly unfavourable',
  },
  sang: { Miếu: 'exalted', Vượng: 'strong', Đắc: 'well-placed', Bình: 'neutral', Hãm: 'weak' },
  voChinhDieu: 'no major star',
  noiCau: ' ', // nối các câu liền nhau trong một đoạn (ja/zh viết liền, không cách)
  sepDs: ', ',
  chinhTinh: ({ ten, sang, hoa, hoaTen }) =>
    `${ten}${sang ? ' (' + sang + ')' : ''}${hoa ? ' [' + hoaTen + ']' : ''}`,
  dongDuKien: (d) =>
    `> Lunar date ${d.ngay}/${d.thang}, year ${d.can} ${d.chi} · element ${d.hanh} · ${d.cuc} · Life Palace at ${d.menhChi} (${d.menhChinh}) · Body Palace in ${d.thanCung} at ${d.thanChi} (${d.thanChinh}) · viewing year ${d.namXem}.`,
  dongCungTienTo: 'Palace at',
  dongCung: (d) =>
    `*Palace at ${d.chi}${d.laThan ? ' · Body Palace' : ''}${d.laMenh ? ' · Life Palace' : ''} · major stars: ${d.chinh} · outlook: ${d.bac}*`,
  bangDaiVan: { cot: ['Cycle', 'Ages', 'Years', 'Palace', 'Score (/10)'], dangDi: ' (current)' },
  // Tuổi hiển thị = tuổi mụ − tuoiTru. Tử vi tính tuổi mụ (sinh năm = 1 tuổi); vi giữ nguyên, en/es/ja/ko in TUỔI THẬT (−1),
  // zh-hant giữ 虛歲 và ghi rõ chữ 虛歲 ở nhãn. Chỉ ảnh hưởng chữ in; logic (giai đoạn, thời điểm) vẫn dùng tuổi mụ.
  tuoiTru: 1,
  khoang: (a, b) => `${a}–${b}`,
  dongDaiVan: (d) =>
    `**Ages ${d.tuoi} (${d.nam}) · cycle in the ${d.cung} (${d.chi}) · score ${d.tong}/10${d.dangDi ? ' · current' : ''}.**`,
  gioiTinh: { nam: 'Male', nu: 'Female' },
  ngayDuong: (d, m, y) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')} (Gregorian)`,
  tieuDe: ({ gioiTinh, ngay, gio }) => `Chart reading — ${gioiTinh}, ${ngay}, hour ${gio}`,
  nganSach: {
    heSoKyTu: 1.29, // đo pilot: bản en dài ×1,29 so với vi (ký tự)
    kyTuMoiToken: 5.7, // từ tiếng Anh ≈ 4,7 chữ + 1 dấu cách
    tach: 'tu',
    donVi: 1,
    chuThuong: 'en',
    tuChucNang:
      'a an and the of to in on at by for with from as is are was were be been being it its this that these those ' +
      'or but if so than then there here you your yours he she they them their we our i me my not no can could ' +
      'will would shall should may might must do does did has have had also just very more most too into over ' +
      'about up down out off who whom what which when where how why all any each some such own same other',
  },
  tuNoi: [
    'also',
    'additionally',
    'moreover',
    'furthermore',
    'in addition',
    'besides',
    'plus',
    'and',
    'but',
    'however',
    'yet',
    'still',
    'then',
    'next',
    'later',
    'meanwhile',
    'on the other hand',
    'conversely',
    'otherwise',
    'therefore',
    'thus',
    'hence',
    'so',
    'that said',
    'even so',
    'one catch',
  ],
  tuNoiBien: true,
};

export default BANG;
