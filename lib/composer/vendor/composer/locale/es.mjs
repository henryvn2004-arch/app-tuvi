// composer/locale/es.mjs — bảng chữ KHUNG tiếng Tây Ban Nha (NHÁP, CẦN_DỊCH: cần người bản ngữ soát; tuteo).
const BANG = {
  ma: 'es',
  trangThai: 'nhap',
  vars: {
    nam: { ban: 'tú', Ban: 'Tú', ban_doi: 'tu esposa', Ban_doi: 'Tu esposa', ban_sh: 'tu', Ban_sh: 'Tu' },
    nu: { ban: 'tú', Ban: 'Tú', ban_doi: 'tu esposo', Ban_doi: 'Tu esposo', ban_sh: 'tu', Ban_sh: 'Tu' },
  },
  chuong: {
    1: 'Visión general',
    2: 'Palacio de la Vida',
    3: 'Carácter',
    4: 'Estudios',
    5: 'Padres',
    6: 'Fortuna y Virtud',
    7: 'Propiedades',
    8: 'Carrera (palacio)',
    9: 'Amistades y subordinados',
    10: 'Viajes y traslados',
    11: 'Salud (palacio)',
    12: 'Riqueza (palacio)',
    13: 'Hijos',
    14: 'Pareja',
    15: 'Hermanos',
    16: 'Gran Ciclo',
    17: 'Pequeño Límite',
    18: 'Año Fluyente',
    19: 'Configuraciones',
    20: 'Trayectoria profesional',
    21: 'Vida sentimental',
    22: 'Salud',
    23: 'Dinero',
    24: 'Destino',
  },
  tenTongQuanDaiVan: (ch) => `Visión general del ${ch[16]}`,
  tenDaiVan: (ch, i, a, b) => `${ch[16]} ${i} · de ${a} a ${b} años`,
  pv: {
    dong_cung: 'dentro del propio palacio',
    xung_chieu: 'desde el palacio opuesto',
    tam_hop: 'por el triángulo de palacios aliados',
    hoi_hop: 'por la convergencia de palacios',
    giap_cung: 'desde los dos palacios contiguos',
  },
  bac: {
    'Tốt rõ': 'claramente favorable',
    Khá: 'bastante favorable',
    'Trung bình': 'medio',
    Yếu: 'débil',
    'Xấu rõ': 'claramente desfavorable',
  },
  sang: { Miếu: 'exaltada', Vượng: 'fuerte', Đắc: 'bien ubicada', Bình: 'neutra', Hãm: 'debilitada' },
  voChinhDieu: 'sin estrella principal',
  noiCau: ' ', // nối các câu liền nhau trong một đoạn (ja/zh viết liền, không cách)
  sepDs: ', ',
  chinhTinh: ({ ten, sang, hoa, hoaTen }) =>
    `${ten}${sang ? ' (' + sang + ')' : ''}${hoa ? ' [' + hoaTen + ']' : ''}`,
  dongDuKien: (d) =>
    `> Fecha lunar ${d.ngay}/${d.thang}, año ${d.can} ${d.chi} · elemento ${d.hanh} · ${d.cuc} · Palacio de la Vida en ${d.menhChi} (${d.menhChinh}) · Palacio del Cuerpo en ${d.thanCung}, en ${d.thanChi} (${d.thanChinh}) · año de consulta ${d.namXem}.`,
  dongCungTienTo: 'Palacio en',
  dongCung: (d) =>
    `*Palacio en ${d.chi}${d.laThan ? ' · Palacio del Cuerpo' : ''}${d.laMenh ? ' · Palacio de la Vida' : ''} · estrellas principales: ${d.chinh} · tendencia: ${d.bac}*`,
  bangDaiVan: { cot: ['Ciclo', 'Edad', 'Años', 'Palacio', 'Puntuación (/10)'], dangDi: ' (actual)' },
  // Tuổi hiển thị = tuổi mụ − tuoiTru. Tử vi tính tuổi mụ (sinh năm = 1 tuổi); vi giữ nguyên, en/es/ja/ko in TUỔI THẬT (−1),
  // zh-hant giữ 虛歲 và ghi rõ chữ 虛歲 ở nhãn. Chỉ ảnh hưởng chữ in; logic (giai đoạn, thời điểm) vẫn dùng tuổi mụ.
  tuoiTru: 1,
  khoang: (a, b) => `${a}–${b}`,
  dongDaiVan: (d) =>
    `**De ${d.tuoi} años (${d.nam}) · ciclo en el ${d.cung} (${d.chi}) · puntuación ${d.tong}/10${d.dangDi ? ' · actual' : ''}.**`,
  gioiTinh: { nam: 'Hombre', nu: 'Mujer' },
  ngayDuong: (d, m, y) =>
    `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y} (calendario gregoriano)`,
  tieuDe: ({ gioiTinh, ngay, gio }) => `Lectura de la carta — ${gioiTinh}, ${ngay}, hora ${gio}`,
  nganSach: {
    heSoKyTu: 1.45, // ƯỚC (chưa đo pilot): dài hơn en một chút
    kyTuMoiToken: 6.0,
    tach: 'tu',
    donVi: 1,
    chuThuong: 'es',
    tuChucNang:
      'el la los las un una unos unas de del al y e o u a en con por para sin sobre entre que se su sus lo le les ' +
      'es son era fue ser está están tu tus te ti me mi mis no ni si como pero más muy ya también solo cuando ' +
      'donde este esta estos estas ese esa eso esto aquí allí cada todo toda todos todas otro otra',
  },
  tuNoi: [
    'además',
    'también',
    'asimismo',
    'por otro lado',
    'por otra parte',
    'sin embargo',
    'pero',
    'y',
    'e',
    'aun así',
    'así que',
    'por eso',
    'por lo tanto',
    'entonces',
    'en cambio',
    'igualmente',
    'eso sí',
    'después',
  ],
  tuNoiBien: true,
};

export default BANG;
