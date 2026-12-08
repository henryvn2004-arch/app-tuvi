// composer/xac-dinh-gio.mjs — bộ chấm "xác định giờ sinh", 0 token.
//   kiemBoc(boc, { phienBan })   → { loi, duDuLieu }   kiểm một bản bóc tiểu sử trước khi chấm
//   xacDinhGio(engine, {...})    → { gio, chon }       chấm 12 canh, chọn canh khớp nhất
// `engine` = createEngine() của lib/engine-core.mjs (cần computeChart), KHÔNG phải loadEngine() của composer.
// Đầu vào: tiểu sử đã bóc (schema docs/reports/xac-dinh-gio/SCHEMA.md),
// ngày sinh, giới. Lập 12 lá số (một lá mỗi canh giờ, cùng quy ước asRecorded với thư viện), chấm mỗi lá theo
// ba bảng giống trang nghiệm chứng (bản mệnh · đại vận · năm bước ngoặt), rồi chọn giờ có tỷ lệ khớp cao nhất.
// Không có "giờ đúng" để so: mục tiêu là giờ khớp tiểu sử nhất theo engine.
export const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
/** Giờ đồng hồ đại diện của canh i (Tý lấy 0h), giống app-tuvi `gioDaiDien`. */
export const gioDaiDien = (i) => (i === 0 ? 0 : i * 2);

const HANG = { '🟢': 2, '🟡': 1, '🔴': 0 };
const CHAT = { tot: 2, vua: 1, xau: 0 };
const NHAN_HANG = ['xấu', 'vừa', 'tốt'];
// Nét bản mệnh → cung. Thang 0–3: ≥2 là "nổi bật" ⇒ cung phải ở nửa trên của 12 cung.
const NET_SO = {
  su_nghiep: 'Quan Lộc',
  tai_chinh: 'Tài Bạch',
  danh_tieng: 'Mệnh',
  xuat_ngoai: 'Thiên Di',
  hoc_van: 'Phụ Mẫu',
};
const NET_LOAI = {
  hon_nhan: ['Phu Thê', 'em', 'truc_trac'],
  suc_khoe: ['Tật Ách', 'tot', 'kem'],
  gia_dinh_goc: ['Phụ Mẫu', 'thuan', 'kho'],
  con_cai: ['Tử Tức', 'tot', 'kho'],
};
const NHAN_NET = {
  su_nghiep: 'Sự nghiệp',
  tai_chinh: 'Tài chính',
  danh_tieng: 'Danh tiếng',
  xuat_ngoai: 'Xuất ngoại',
  hoc_van: 'Học vấn',
  hon_nhan: 'Hôn nhân',
  suc_khoe: 'Sức khoẻ',
  gia_dinh_goc: 'Gia đình gốc',
  con_cai: 'Con cái',
};
// Loại sự kiện → cung liên quan (sự kiện rơi đúng năm tiểu hạn/lưu niên ở cung này thì tính khớp).
const SK_CUNG = {
  dinh_su_nghiep: 'Quan Lộc',
  nham_chuc: 'Quan Lộc',
  tac_pham: 'Quan Lộc',
  khoi_nghiep: 'Quan Lộc',
  phap_ly: 'Quan Lộc',
  be_boi: 'Quan Lộc',
  that_bai: 'Quan Lộc',
  hoc_van: 'Phụ Mẫu',
  ket_hon: 'Phu Thê',
  ly_hon: 'Phu Thê',
  sinh_con: 'Tử Tức',
  mat_nguoi_than: 'Phụ Mẫu',
  benh: 'Tật Ách',
  tai_nan: 'Tật Ách',
  qua_doi: 'Tật Ách',
  di_cu: 'Thiên Di',
  tai_chinh: 'Tài Bạch',
};
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0;
};
const rate = (rows) => {
  const n = rows.filter((r) => r.ketLuan !== 'chua-kiem-chung').length;
  return n ? Math.round((100 * rows.filter((r) => r.ketLuan === 'khop').length) / n) : null;
};

/** Một lá số đã chấm: ba bảng dòng khớp/trượt + tỷ lệ từng bảng. */
function chamLa(ch, boc, namCuoi) {
  const ls = ch.ls;
  const al = ch.amLich.year;
  const cs = Object.fromEntries(Object.entries(ls.cungScores || {}).map(([k, v]) => [k, v.tong]));
  const medCung = median(Object.values(cs));
  const banMenh = [];
  for (const [k, cung] of Object.entries(NET_SO)) {
    const v = boc.net?.[k];
    if (!Number.isInteger(v) || cs[cung] == null) continue;
    const cao = cs[cung] >= medCung;
    banMenh.push({
      net: NHAN_NET[k],
      doiThat: `${v}/3`,
      cung,
      diem: cs[cung],
      laSo: cao ? 'nửa mạnh của 12 cung' : 'nửa yếu của 12 cung',
      ketLuan: cao === v >= 2 ? 'khop' : 'truot',
    });
  }
  for (const [k, [cung, tot, xau]] of Object.entries(NET_LOAI)) {
    const v = boc.net?.[k];
    if ((v !== tot && v !== xau) || cs[cung] == null) continue;
    const cao = cs[cung] >= medCung;
    banMenh.push({
      net: NHAN_NET[k],
      doiThat: v,
      cung,
      diem: cs[cung],
      laSo: cao ? 'nửa mạnh của 12 cung' : 'nửa yếu của 12 cung',
      ketLuan: cao === (v === tot) ? 'khop' : 'truot',
    });
  }
  const dvs = (ls.daiVans || []).filter((v) => v.scoring);
  const dvTai = (nam) => dvs.find((v) => v.tuoiStart <= nam - al + 1 && nam - al + 1 <= v.tuoiEnd);
  const daiVan = [];
  for (const g of boc.giai_doan || []) {
    const dv = dvTai(Math.floor((g.tu + g.den) / 2));
    const h = dv && HANG[dv.scoring.flag];
    if (h == null) continue;
    daiVan.push({
      tu: g.tu,
      den: g.den,
      doiThat: g.chat,
      thuTu: dvs.indexOf(dv) + 1,
      cung: ls.palaces[dv.cungIdx].cungName,
      diem: dv.scoring.tong,
      laSo: NHAN_HANG[h],
      ketLuan: h === CHAT[g.chat] ? 'khop' : 'truot',
    });
  }
  const tv = Object.fromEntries((ls.tieuVanScores || []).map((t) => [t.nam, t]));
  const medNam = median((ls.tieuVanScores || []).filter((t) => t.nam <= namCuoi).map((t) => t.mainScore));
  const namMoc = [];
  for (const e of boc.su_kien || []) {
    if ((e.muc ?? 1) < 2) continue;
    const t = tv[e.nam];
    if (!t) continue;
    const cung = SK_CUNG[e.loai];
    const trungCung = !!cung && (t.tieuHanCung === cung || t.luuNienCung === cung);
    const theoDiem = t.mainScore >= medNam === (e.huong === 'tot');
    namMoc.push({
      nam: e.nam,
      suKien: e.ghi,
      huong: e.huong,
      diemNam: t.mainScore,
      tieuHan: t.tieuHanCung,
      luuNien: t.luuNienCung,
      lyDo: trungCung
        ? `${e.huong === 'tot' ? 'tiểu hạn/lưu niên' : 'hạn'} rơi cung ${cung}`
        : `điểm năm ${t.mainScore} ${t.mainScore >= medNam ? '≥' : '<'} trung vị ${medNam}`,
      ketLuan: theoDiem || trungCung ? 'khop' : 'truot',
    });
  }
  const tyLe = { banMenh: rate(banMenh), daiVan: rate(daiVan), namMoc: rate(namMoc) };
  const co = Object.values(tyLe).filter((x) => x != null);
  return {
    banMenh,
    daiVan,
    namMoc,
    tyLe,
    tong: co.length ? Math.round(co.reduce((a, b) => a + b, 0) / co.length) : 0,
  };
}

/**
 * Chấm 12 giờ. `engine` = createEngine() của lib/engine-core.mjs. Trả { gio: [12 kết quả], chon: chỉ số canh }.
 * Xếp: tỷ lệ chung (trung bình ba bảng) cao nhất; hoà thì năm bước ngoặt, rồi đại vận; còn hoà thì canh sớm hơn.
 */
export function xacDinhGio(engine, { ngay, gioiTinh, boc, namXem = 2026 }) {
  const [y, m, d] = ngay.split('-').map(Number);
  const mat = (boc.su_kien || []).find((e) => e.loai === 'qua_doi');
  const namCuoi = mat ? mat.nam : namXem;
  const gio = CHI.map((chi, i) => {
    const ch = engine.computeChart({
      y,
      m,
      d,
      hour: gioDaiDien(i),
      minute: 0,
      gender: gioiTinh,
      asRecorded: true,
      namXem,
    });
    ch.text(); // formatter điền điểm cung/năm
    const menh = ch.ls.palaces.find((p) => p.isMenh);
    return {
      i,
      chi,
      menh: `${menh.diaChi} · ${(menh.majorStars || []).map((s) => s.ten).join(', ') || 'vô chính diệu'}`,
      ...chamLa(ch, boc, namCuoi),
    };
  });
  const k = (g) => [g.tong, g.tyLe.namMoc ?? -1, g.tyLe.daiVan ?? -1, -g.i];
  const chon = [...gio].sort((a, b) => {
    const A = k(a),
      B = k(b);
    for (let j = 0; j < A.length; j++) if (A[j] !== B[j]) return B[j] - A[j];
    return 0;
  })[0].i;
  return { gio, chon };
}

// ── Kiểm bản bóc ───────────────────────────────────────────────
export const LOAI_SU_KIEN = [
  'dinh_su_nghiep',
  'nham_chuc',
  'tac_pham',
  'khoi_nghiep',
  'hoc_van',
  'ket_hon',
  'ly_hon',
  'sinh_con',
  'mat_nguoi_than',
  'benh',
  'tai_nan',
  'phap_ly',
  'be_boi',
  'that_bai',
  'di_cu',
  'tai_chinh',
  'qua_doi',
];
/** Ngưỡng "đủ dữ liệu để chọn giờ" (workplan R2): ít nhất 5 sự kiện có năm và 2 giai đoạn. */
export const NGUONG = { suKien: 5, giaiDoan: 2 };
const NET_DIEM = ['su_nghiep', 'tai_chinh', 'danh_tieng', 'xuat_ngoai', 'hoc_van'];
const NET_CHU = {
  hon_nhan: ['em', 'truc_trac', 'khong_ro'],
  suc_khoe: ['tot', 'kem', 'khong_ro'],
  gia_dinh_goc: ['thuan', 'kho', 'khong_ro'],
  con_cai: ['tot', 'kho', 'khong_ro'],
};

/**
 * Kiểm một bản bóc theo schema. `phienBan` '1.1' (mặc định) bắt buộc `ghi_en`; '1' là bản pilot cũ.
 * `duDuLieu` = đủ ngưỡng để chọn giờ; thiếu thì trang ghi "không đủ dữ liệu", không chọn canh.
 */
export function kiemBoc(boc, { phienBan = '1.1' } = {}) {
  const loi = [];
  const chu = (x, max) => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
  if (!boc || typeof boc !== 'object') return { loi: ['không phải object'], duDuLieu: false };
  if (!chu(boc.slug, 120)) loi.push('slug');
  const sk = Array.isArray(boc.su_kien) ? boc.su_kien : (loi.push('su_kien không phải mảng'), []);
  sk.forEach((e, i) => {
    const o = `su_kien[${i}]`;
    if (!Number.isInteger(e?.nam) || e.nam < 1800 || e.nam > 2100) loi.push(`${o}.nam`);
    if (!LOAI_SU_KIEN.includes(e?.loai)) loi.push(`${o}.loai`);
    if (e?.huong !== 'tot' && e?.huong !== 'xau') loi.push(`${o}.huong`);
    if (![1, 2, 3].includes(e?.muc)) loi.push(`${o}.muc`);
    if (!chu(e?.ghi, 160)) loi.push(`${o}.ghi`);
    if (phienBan !== '1' && !chu(e?.ghi_en, 160)) loi.push(`${o}.ghi_en`);
  });
  const gd = Array.isArray(boc.giai_doan) ? boc.giai_doan : (loi.push('giai_doan không phải mảng'), []);
  gd.forEach((g, i) => {
    if (!Number.isInteger(g?.tu) || !Number.isInteger(g?.den) || g.tu > g.den)
      loi.push(`giai_doan[${i}].tu/den`);
    if (!['tot', 'vua', 'xau'].includes(g?.chat)) loi.push(`giai_doan[${i}].chat`);
  });
  const net = boc.net && typeof boc.net === 'object' ? boc.net : (loi.push('net'), {});
  for (const k of NET_DIEM) if (net[k] != null && ![0, 1, 2, 3].includes(net[k])) loi.push(`net.${k}`);
  for (const [k, ok] of Object.entries(NET_CHU))
    if (net[k] != null && !ok.includes(net[k])) loi.push(`net.${k}`);
  const duDuLieu = loi.length === 0 && sk.length >= NGUONG.suKien && gd.length >= NGUONG.giaiDoan;
  return { loi, duDuLieu };
}
