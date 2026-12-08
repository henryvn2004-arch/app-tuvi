// composer/locale/vi.mjs — bảng chữ KHUNG tiếng Việt (chuẩn). Mọi chuỗi ở đây là nguyên văn từng nằm cứng trong
// compose.mjs / chuong.mjs / lint.mjs / ngan-sach.mjs; đổi một chữ ở đây là đổi bản ra tiếng Việt (test golden bắt).
// Nội dung luận KHÔNG nằm ở đây — nó nằm trong library/<locale>/thu-vien.json.
// Dữ liệu engine (tên sao, cung, chi, can, cục, hành, độ sáng) giữ tiếng Việt: lớp hiển thị (lib/terms.ts) lo.
const BANG = {
  ma: 'vi',
  trangThai: 'chuan',

  // Biến điền chỗ trống {ban} {Ban} {ban_doi} {Ban_doi} theo giới người đọc. `phu` = biến thêm (chỉ khi thư viện dùng).
  vars: {
    nam: { ban: 'anh', Ban: 'Anh', ban_doi: 'vợ', Ban_doi: 'Vợ' },
    nu: { ban: 'chị', Ban: 'Chị', ban_doi: 'chồng', Ban_doi: 'Chồng' },
  },

  // Tên chương = PHAN_LABELS (lib/pdf/phan-labels.ts). 1 = tổng quan, 2–15 = 12 cung + tâm tính/học vấn, 16 = đại vận.
  chuong: {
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
  },
  tenTongQuanDaiVan: (ch) => `Tổng Quan ${ch[16]}`,
  tenDaiVan: (ch, i, a, b) => `${ch[16]} ${i} · ${a}–${b} tuổi`,

  // Phạm vi cách cục → cụm trạng ngữ điền vào {pham_vi}.
  pv: {
    dong_cung: 'ngay trong cung',
    xung_chieu: 'từ cung đối diện chiếu sang',
    tam_hop: 'trong thế tam hợp',
    hoi_hop: 'trong thế hội hợp',
    giap_cung: 'ở hai cung kẹp hai bên',
  },
  // Nhãn "Luận sao" của engine → chữ in ở dòng xu hướng cung và chỗ {bac_menh}/{bac_than}.
  bac: { 'Tốt rõ': 'tốt rõ', Khá: 'khá', 'Trung bình': 'trung bình', Yếu: 'yếu', 'Xấu rõ': 'xấu rõ' },
  // Độ sáng sao (engine) → chữ in. Thiếu mục thì dùng chữ engine viết thường.
  sang: { Miếu: 'miếu', Vượng: 'vượng', Đắc: 'đắc', Bình: 'bình', Hãm: 'hãm' },
  voChinhDieu: 'vô chính diệu',
  noiCau: ' ', // nối các câu liền nhau trong một đoạn (ja/zh viết liền, không cách)
  sepDs: ', ',
  /** Một chính tinh trong dòng "chính tinh: …": sao + độ sáng + tứ hoá. */
  chinhTinh: ({ ten, sang, hoa }) => `${ten}${sang ? ' ' + sang : ''}${hoa ? ' hoá ' + hoa : ''}`,

  // Câu mốc t0 / dòng dữ kiện đầu chương 1.
  dongDuKien: (d) =>
    `> Âm lịch ${d.ngay}/${d.thang} năm ${d.can} ${d.chi} · bản mệnh ${d.hanh} · ${d.cuc} · Mệnh tại ${d.menhChi} (${d.menhChinh}) · Thân cư ${d.thanCung} tại ${d.thanChi} (${d.thanChinh}) · năm xem ${d.namXem}.`,
  // Dòng nghiêng đầu mỗi chương cung. `dongCungTienTo` dùng để loại dòng này khỏi bộ dò câu lặp.
  dongCungTienTo: 'Cung đóng',
  dongCung: (d) =>
    `*Cung đóng tại ${d.chi}${d.laThan ? ' · Thân cư' : ''}${d.laMenh ? ' · Mệnh' : ''} · chính tinh: ${d.chinh} · xu hướng: ${d.bac}*`,

  // Bảng chương 14 + dòng tiêu đề từng đại vận.
  bangDaiVan: { cot: ['Đại vận', 'Tuổi', 'Năm', 'Cung', 'Điểm (/10)'], dangDi: ' (đang đi)' },
  // Tuổi hiển thị = tuổi mụ − tuoiTru. Tử vi tính tuổi mụ (sinh năm = 1 tuổi); vi giữ nguyên, en/es/ja/ko in TUỔI THẬT (−1),
  // zh-hant giữ 虛歲 và ghi rõ chữ 虛歲 ở nhãn. Chỉ ảnh hưởng chữ in; logic (giai đoạn, thời điểm) vẫn dùng tuổi mụ.
  tuoiTru: 0,
  khoang: (a, b) => `${a}–${b}`, // tuổi / năm: "3–12", "1986–1995" (vào {dv_tuoi} {dv_nam} … và bảng)
  dongDaiVan: (d) =>
    `**${d.tuoi} tuổi (${d.nam}) · đại vận tại ${d.cung} (${d.chi}) · điểm ${d.tong}/10${d.dangDi ? ' · đang đi' : ''}.**`,

  // Tiêu đề báo cáo.
  gioiTinh: { nam: 'Nam', nu: 'Nữ' },
  ngayDuong: (d, m, y) => `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y} dương lịch`,
  tieuDe: ({ gioiTinh, ngay, gio }) => `Luận giải lá số — ${gioiTinh}, ${ngay}, giờ ${gio}`,

  // Ngân sách cụm (ngan-sach.mjs). Số đo pilot: độ dài ký tự so với vi. `kyTuMoiToken` = số ký tự trung bình
  // của MỘT token đếm n-gram (kể cả dấu cách) — vi: âm tiết ≈ 4,3. heSo = heSoKyTu × 4,3 / kyTuMoiToken.
  nganSach: {
    heSoKyTu: 1,
    kyTuMoiToken: 4.3,
    tach: 'tu', // 'tu' = tách theo khoảng trắng · 'chu' = mỗi chữ một token (ja, zh)
    donVi: 1, // số token ứng với một "âm tiết" khi tính n-gram 2–5 (ja/zh: 2 chữ ≈ 1 từ)
    chuThuong: 'vi', // BCP-47 cho toLocaleLowerCase / viết hoa đầu
    tuChucNang:
      'và của là có không cho một những các được với trong khi thì mà này đó ở đã sẽ cũng còn ' +
      'như để từ tới đến rất hơn nhất lại vẫn chỉ cả mỗi mọi nên hay hoặc nếu vì nhưng thế ' +
      'ra vào lên xuống đi anh chị mình người ai gì nào đâu sao bị bởi theo về trên dưới ' +
      'rồi đang cứ chưa chẳng đừng phải thể làm nó họ ta tôi em ông bà ấy kia đây thôi ngay ' +
      'cùng nữa luôn mới càng quá khá tự do tại sau trước giữa ngoài cái việc chuyện',
  },

  // Lint vị trí: từ nối mở câu (giả định có câu đứng trước). `bien` = đòi ranh giới chữ sau từ nối (ngôn ngữ có khoảng trắng).
  tuNoi: [
    'thêm',
    'ngoài ra',
    'cũng',
    'còn',
    'mặt khác',
    'bên cạnh đó',
    'đồng thời',
    'hơn nữa',
    'lại',
    'và',
    'với lại',
    'nữa',
    'tiếp theo',
    'kế đến',
    'sau đó',
    'ngược lại',
    'trái lại',
    'tuy nhiên',
    'tuy vậy',
    'nhưng',
    'song',
    'có điều',
    'mặt kia',
    'chỉ có một chỗ',
    'vì vậy',
    'do đó',
    'thế nên',
    'cho nên',
    'như vậy',
    'bởi vậy',
    'chính vì',
    'vậy thì',
    'vậy',
  ],
  tuNoiBien: true,
};

export default BANG;
