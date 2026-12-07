// ============================================================
// composer/compose.mjs — BỘ GHÉP luận giải Tử Vi RULE-BASED (v4, hàm thuần).
//
//   compose(birth, { library, namXem, engine? }) → { meta, chapters, report }
//
// • birth   { day, month, year, hour, minute, gender: 'nam'|'nu', country?, tz?, asRecorded? }
//           asRecorded = hồ sơ thư viện: giờ giữ nguyên như ghi, lịch 'vn' (bỏ qua country/tz).
//           country = mã nước ISO nơi sinh (bỏ trống = VN); tz = múi IANA (bỏ trống = múi đầu của nước).
//           Sinh ở VN đi ĐÚNG đường cũ của repo (VnTimezone.toVnHour, lịch 'vn'); nơi khác đi
//           NoiSinh.quyDoi (đổi giờ dân sự nơi sinh sang ngày/giờ/lịch của truyền thống nơi đó).
// • library nội dung `thu-vien.json` đã parse (KHÔNG đọc file trong hàm này).
// • namXem  năm xem — TRUYỀN VÀO, không phụ thuộc lib/engine/namxem.ts.
// • engine  kết quả `loadEngine()`; bỏ trống thì tự nạp một lần theo thư mục repo hiện tại.
// • ten     hook (vi, kind?) → tên locale cho tên engine điền (composer/thuat-ngu.mjs `dungTen`); bỏ trống = giữ tên Việt.
// • locale  mã ngôn ngữ của THƯ VIỆN (mặc định 'vi'). Quyết định bảng chữ khung (composer/locale/<mã>.mjs): tên chương,
//           biến {ban}…, nhãn, cách viết tuổi/năm, hệ số ngân sách. Thư viện phải là bản cùng locale.
//
// Hàm thuần: cùng (birth, library, namXem) → cùng kết quả từng byte; không đọc đồng hồ, không
// ghi file, không giữ trạng thái giữa hai lần gọi (mọi bộ đếm nằm trong thân hàm).
//
// LUẬT KHÔNG ĐỔI: mỗi khối văn chỉ biết khoá của nó · cá nhân hoá chỉ đến từ bộ ghép (chọn khối,
// sắp thứ tự, điền chỗ trống, bắn luật lật/nối) · cấm sửa tay bản ra.
//
// Mọi con số (cung, sao, độ sáng, tứ hoá, Tuần/Triệt, điểm đại vận, sao lưu, nhãn "Luận sao")
// đều ĐỌC từ engine/formatter.
// ============================================================
import { loadEngine } from './engine.mjs';
import { NganSach } from './ngan-sach.mjs';
import { khungChuong, THU_TU_CUNG, chuongRaMarkdown } from './chuong.mjs';
import { layBang } from './locale/index.mjs';

let ENGINE_MAC_DINH = null;
const engineMacDinh = () => (ENGINE_MAC_DINH ||= loadEngine());

const GIO_HOURS = [23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const LUC_SAT = ['Kình Dương', 'Đà La', 'Hỏa Tinh', 'Linh Tinh', 'Địa Không', 'Địa Kiếp'];
const BAC = { 'Tốt rõ': 5, Khá: 4, 'Trung bình': 3, Yếu: 2, 'Xấu rõ': 1 };
const PV_HS = { dong_cung: 1.0, xung_chieu: 0.8, tam_hop: 0.6, hoi_hop: 0.6, giap_cung: 0.5 };
const NGUONG = 2.0; // ngưỡng "vượt" cho cả tốt lẫn xấu (luật câu lật R4)
const TONE = { 'Tốt rõ': 'tot', Khá: 'tot', 'Trung bình': 'trung', Yếu: 'yeu', 'Xấu rõ': 'yeu' };
const UT_LAT = { R4: 30, R1: 20, R3: 10 };
const SINH = { Kim: 'Thủy', Thủy: 'Mộc', Mộc: 'Hỏa', Hỏa: 'Thổ', Thổ: 'Kim' };
const KHAC = { Kim: 'Mộc', Mộc: 'Thổ', Thổ: 'Thủy', Thủy: 'Hỏa', Hỏa: 'Kim' };

// Khoá bậc/ giai đoạn tuổi (khối đại vận/vận hạn) — theo tuổi GIỮA đại vận.
const giaiDoan = (a, b) => {
  const m = (a + b) / 2;
  return m < 13 ? 'thieu_nien' : m < 30 ? 'thanh_nien' : m < 60 ? 'trung_nien' : 'lao_nien';
};

function hash(str) {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Giờ đồng hồ nơi sinh → (ngày, giờ, lịch) đưa vào engine. Xem chú thích đầu `noi-sinh.js`. */
export function giaiNoiSinh(birth, eng) {
  const country = String(birth.country || 'VN').toUpperCase();
  const goc = {
    ngay: birth.day,
    thang: birth.month,
    nam: birth.year,
    gio: birth.hour,
    phut: birth.minute,
  };
  // Hồ sơ thư viện người nổi tiếng: giờ đọc ĐÚNG như ghi (không đổi múi), lịch 'vn' — cùng quy ước
  // `asRecorded` của lib/engine-core.mjs mà phần nghiệm chứng đã kiểm, để luận giải nói đúng lá số trên trang.
  if (birth.asRecorded) return { ...goc, lich: 'vn', noiSinh: 'VN', tz: null, goc };
  if (country === 'VN') {
    // Đường cũ của repo: chỉ đổi giờ theo bảng múi giờ lịch sử VN, KHÔNG đổi ngày, lịch 'vn'.
    const vn = eng.VnTimezone.toVnHour(birth.hour, birth.minute, 420, birth.day, birth.month, birth.year);
    return { ...goc, gio: vn.h, phut: vn.m, lich: 'vn', noiSinh: 'VN', tz: null, goc };
  }
  const q = eng.NoiSinh.quyDoi(goc, country, birth.tz || undefined);
  return { ...q, noiSinh: country, tz: birth.tz || null, goc };
}

export function compose(birth, opts = {}) {
  const TV = opts.library;
  if (!TV) throw new Error('compose: thiếu opts.library (thu-vien.json đã parse)');
  const NAM_XEM = opts.namXem;
  if (!Number.isInteger(NAM_XEM)) throw new Error('compose: opts.namXem phải là số nguyên (năm xem)');
  if (birth.gender !== 'nam' && birth.gender !== 'nu')
    throw new Error("compose: gender phải là 'nam' | 'nu'");
  const locale = opts.locale || 'vi';
  const L = layBang(locale);
  // Hook tên engine → tên locale (thuat-ngu.json, qua composer/thuat-ngu.mjs). Không truyền = đồng nhất (vi, hoặc kiểm tra thô).
  const ten = opts.ten || ((vi) => vi);
  const tuoiTru = L.tuoiTru || 0; // tuổi hiển thị = tuổi mụ − tuoiTru (xem bảng locale); logic vẫn dùng tuổi mụ
  const tuoiHien = (a, b) => L.khoang(a - tuoiTru, b - tuoiTru);
  const eng = opts.engine || engineMacDinh();
  const { E, VnTimezone: VT, cachCucAll: CC_ALL } = eng;
  const STAR_NAMES = Object.keys(E.STAR_DATA);

  const LOG = [];
  const log = (...a) => LOG.push(a.join(' '));
  if (L.trangThai !== 'chuan') log(`[bảng chữ khung locale ${locale} là bản NHÁP, cần soát]`);
  const MISSING = [];
  const USED = new Set();
  const USED_CH = new Map(); // khoá khối → tập số chương đã dùng (chỉ để báo cáo, không ảnh hưởng văn)
  let CUR_CH = 0;
  const LOC_TUOI = [];
  const DA_DUNG = new Set();

  // ── Lá số từ engine ─────────────────────────────────────────
  const ns = giaiNoiSinh(birth, eng);
  const gioIdx = VT.hourMinToGioIdx(ns.gio, ns.phut);
  const conv = E.convertDuongToAm(ns.ngay, ns.thang, ns.nam, GIO_HOURS[gioIdx], ns.lich);
  if (!conv || !conv.amLich)
    throw new Error('compose: ngoài tầm bảng âm lịch (1900–2100) hoặc ngày không hợp lệ');
  const AL = conv.amLich;
  const ls = E.anSaoLaSo({
    ngayAL: AL.day,
    thangAL: AL.month,
    namAL: AL.year,
    canNam: conv.canNam,
    chiNam: conv.chiNam,
    gioIdx,
    gioitinh: birth.gender,
    namXem: NAM_XEM,
  });
  const lasoText = E.formatLaSoV2(ls);
  // Khoá hash của lá số: lá VN giữ nguyên dạng cũ (bản 1984 không đổi hash), lịch khác thêm hậu tố.
  const LS_KEY = `${AL.year}-${AL.month}-${AL.day}-${gioIdx}-${birth.gender}${ns.lich === 'vn' ? '' : '-' + ns.lich}`;

  // ── Ngân sách cụm ──────────────────────────────────────────
  const ENT = [
    ...STAR_NAMES,
    ...THU_TU_CUNG,
    ...CHI,
    'Tuần',
    'Triệt',
    'Thân',
    'Hóa Lộc',
    'Hóa Quyền',
    'Hóa Khoa',
    'Hóa Kỵ',
  ];
  // tên đã dịch cũng là tên riêng engine điền → không tính vào lặp văn
  const B = new NganSach(TV._ngan_sach || {}, [...ENT, ...ENT.map((x) => ten(x))], locale);
  /** In một mảnh văn đã chọn (không có lựa chọn): thay từ theo ngân sách rồi ghi nhận. */
  const co = (t) => {
    if (!t) return '';
    return B.them(B.xoay(t));
  };

  // ── Thư viện ───────────────────────────────────────────────
  function blk(group, key) {
    const b = TV[group] && TV[group][key];
    if (!b) {
      MISSING.push(`${group} :: ${key}`);
      return null;
    }
    USED.add(`${group}::${key}`);
    (
      USED_CH.get(`${group}::${key}`) || USED_CH.set(`${group}::${key}`, new Set()).get(`${group}::${key}`)
    ).add(CUR_CH);
    return b;
  }
  const co_ = (group, key) => !!(TV[group] && TV[group][key]);

  // ── Biến điền chỗ trống (KHÔNG phải nội dung luận) ─────────
  const VARS = L.vars[birth.gender];
  // Slot do engine điền mang TÊN tiếng Việt → đổi sang tên locale lúc điền (không hậu xử lý cả văn bản).
  const SLOT_KIND = {
    cung: 'cung',
    cung_than: 'cung',
    cung_truoc: 'cung',
    cung_dich: 'cung',
    dv_cung: 'cung',
    day_cung: 'cung',
    dinh_cung: 'cung',
    hien_cung: 'cung',
    tt: 'tt',
    menh: 'hanh',
    cuc: 'cuc',
    cach: 'cach',
    sao: 'sao',
    sao_xau: 'sao',
  };
  const tenSlot = (k, val) => {
    const kind = SLOT_KIND[k];
    if (!kind || val == null || val === '') return val;
    // danh sách sao nối bằng ", " (tên cách cục có dấu phẩy nên KHÔNG tách)
    return kind === 'sao'
      ? String(val)
          .split(', ')
          .map((x) => ten(x, 'sao'))
          .join(L.sepDs)
      : ten(String(val), kind);
  };
  function fill(t, extra = {}) {
    if (!t) return '';
    const v = { ...VARS, ...extra };
    return t.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(tenSlot(k, v[k])) : m));
  }

  /**
   * Chọn một biến thể: khởi đầu theo hash của lá số, bỏ bản đã in nguyên văn, và chọn bản
   * làm VƯỢT ÍT NHẤT ngân sách cụm (ưu tiên bản không vượt). `phu: true` = câu phụ: nếu bản
   * tốt nhất vẫn vượt ngân sách thì BỎ câu (trả ''), vì thiếu nó bản luận không mất ý chính.
   * Có `extra.__tuychon` để ghi nhận vào nhật ký tên chỗ chọn.
   */
  function chon(v, seed, extra = {}, o = {}) {
    const a = Array.isArray(v) ? v : [v];
    const start = hash(LS_KEY + '|' + seed) % a.length;
    let tot = null;
    for (let i = 0; i < a.length; i++) {
      const t = B.xoay(fill(a[(start + i) % a.length], extra));
      if (DA_DUNG.has(t)) continue;
      const vu = B.vuot(t);
      if (!tot || vu < tot.vu) tot = { t, vu };
      if (vu === 0) break;
    }
    if (!tot) {
      log(`[hết biến thể, buộc lặp] ${seed}`);
      const t = B.xoay(fill(a[start], extra));
      return o.phu && B.vuot(t) > 0 ? bo(seed, 'hết biến thể mà vẫn vượt') : B.them(t);
    }
    if (tot.vu > 0) {
      if (o.phu)
        return bo(
          seed,
          `vượt ${tot.vu}: ${B.chiTiet(tot.t)
            .map((x) => `${x.cum} (${x.truoc}/${x.tran})`)
            .join(', ')}`,
        );
      log(`[vượt ngân sách ${tot.vu}, hết biến thể tốt hơn] ${seed}`);
    }
    DA_DUNG.add(tot.t);
    return B.them(tot.t);
  }
  const DA_BO = [];
  function bo(seed, ly) {
    DA_BO.push(`${seed} — ${ly}`);
    return '';
  }
  /** Câu mở theo vị trí: khối có `<f>_dau` thì dùng nó khi đứng ĐẦU, còn lại dùng `<f>`. */
  const vanVT = (b, f, dau) => (dau && b[f + '_dau'] != null ? b[f + '_dau'] : b[f]);

  // v: chuỗi | mảng biến thể | { thieu_nien, thanh_nien, trung_nien, lao_nien, mac_dinh }.
  // hop: các giai đoạn mà bản mặc định còn đúng; thiếu = đúng mọi tuổi.
  function theoGD(v, gd, hop, ten) {
    if (v == null) return null;
    const ok = !hop || hop.includes(gd);
    if (typeof v === 'string' || Array.isArray(v)) {
      if (ok) return v;
    } else {
      if (v[gd]) return v[gd];
      if (v.mac_dinh && ok) return v.mac_dinh;
    }
    LOC_TUOI.push(`${ten} — không có bản cho ${gd}, bỏ`);
    return null;
  }

  // ── Dữ liệu từng cung, đọc từ engine ─────────────────────────
  const labelOf = {};
  for (const m of lasoText.matchAll(
    /^\[([^\]]+)\] (\S+)[^|]*\| Luận sao: (Tốt rõ|Khá|Trung bình|Yếu|Xấu rõ) \(w:([+-]?[\d.]+)\)/gm,
  )) {
    labelOf[m[1]] = { bac: m[3], w: parseFloat(m[4]) };
  }
  const P = {};
  for (const p of ls.palaces) {
    const names = p.stars.map((s) => s.ten);
    P[p.cungName] = {
      raw: p,
      ten: p.cungName,
      chi: p.diaChi,
      idx: p.idx,
      chinh: p.majorStars.map((s) => ({
        ten: s.ten,
        sang: s.brightness || '',
        hoa: s.hoa || null,
      })),
      sao: names,
      sat: p.stars
        .filter((s) => LUC_SAT.includes(s.ten))
        .map((s) => ({ ten: s.ten, sang: s.brightness || '' })),
      tuan: names.includes('Tuần'),
      triet: names.includes('Triệt'),
      hoa: p.stars.filter((s) => s.hoa).map((s) => ({ hoa: s.hoa, sao: s.ten })),
      tamHop: (p.tamHopCungs || []).map((x) => x.cungName),
      xung: p.xungChieuCung ? p.xungChieuCung.cungName : null,
      giap: [ls.palaces[(p.idx + 11) % 12].cungName, ls.palaces[(p.idx + 1) % 12].cungName],
      bac: labelOf[p.cungName]?.bac || 'Trung bình',
      w: labelOf[p.cungName]?.w ?? 0,
      isMenh: p.isMenh,
      isThan: p.isThan,
    };
    P[p.cungName].vcd = P[p.cungName].chinh.length === 0; // cung trống chính tinh (vô chính diệu)
  }
  const MENH = Object.values(P).find((x) => x.isMenh);
  const THAN = Object.values(P).find((x) => x.isThan);
  const scope = (c, pv) => {
    const x = P[c];
    if (pv === 'dong_cung') return [c];
    if (pv === 'xung_chieu') return [c, x.xung];
    if (pv === 'giap_cung') return x.giap;
    return [c, ...x.tamHop, x.xung]; // tam_hop / hoi_hop = tam phương tứ chính
  };
  const starsIn = (cungs) => cungs.flatMap((c) => P[c].sao);
  const brightOf = (cungs, ten) => {
    for (const c of cungs) {
      const s = P[c].raw.stars.find((x) => x.ten === ten);
      if (s) return s.brightness || '';
    }
    return '';
  };

  // ── Ứng viên cách cục ────────────────────────────────────────
  // Cách cục do ENGINE đặt tên (ls.cachCuc) không có doManh/phạm vi trong cach_cuc_all.json ⇒
  // meta chấm điểm nằm trong thư viện (`meta_cach_engine`).
  const ENGINE_META = TV.meta_cach_engine;
  // Dòng engine "[Sao A, Sao B] tóm tắt" → ĐÚNG mục cach_cuc_all: cùng tóm tắt VÀ cùng bộ sao.
  function joinCC(line, loc) {
    const m = line.match(/^\[([^\]]*)\]\s*/);
    const pre = m ? m[1].split(',').map((x) => x.trim()) : [];
    const t = line.replace(/^\[[^\]]*\]\s*/, '');
    const same = (e) => (e.sao || []).length === pre.length && pre.every((x) => e.sao.includes(x));
    const c = CC_ALL.filter((e) => e.tomTat === t && loc(e));
    return { t, e: c.find(same) || c[0] || null };
  }

  // Độ đặc thù: nhiều sao khớp hơn → cao hơn; sao phụ trợ có mặt → cao hơn; trái độ sáng
  // hoặc đòi sát tinh mà tam phương không đủ → 0 (loại).
  function dacThu(e, cung) {
    const sc = scope(cung, e.pv);
    const chinhSao = e.sao.filter((s) => STAR_NAMES.includes(s) && E.STAR_DATA[s].type === 'chính tinh');
    const txt = `${e.ten} ${e.tomTat || ''} ${e.dieuKien || ''}`;
    const sangs = chinhSao.map((s) => brightOf(sc, s)).filter(Boolean);
    if (/nhiều sao mờ ám/i.test(txt)) {
      const nHam = scope(cung, 'tam_hop')
        .flatMap((c) => P[c].raw.stars)
        .filter((s) => s.brightness === 'Hãm').length;
      if (nHam < 3) return { f: 0, ly_do: `đòi nhiều sao mờ ám mà tam phương chỉ ${nHam} sao hãm` };
    } else if (sangs.length) {
      if (/sáng sủa|miếu|vượng/i.test(txt) && !/mờ ám/i.test(txt) && sangs.every((b) => b === 'Hãm'))
        return { f: 0, ly_do: 'đòi sáng mà sao hãm' };
      if (
        /mờ ám|hãm/i.test(txt) &&
        !/sáng sủa/i.test(txt) &&
        sangs.every((b) => ['Miếu', 'Vượng', 'Đắc'].includes(b))
      )
        return { f: 0, ly_do: 'đòi mờ ám mà sao sáng' };
    }
    const tp = starsIn(scope(cung, 'tam_hop'));
    const nSatTp = LUC_SAT.filter((s) => tp.includes(s)).length;
    if (/(nhiều|gặp|hội).{0,12}(sát tinh|Sát tinh)/.test(txt) && nSatTp < 2)
      return { f: 0, ly_do: `đòi sát tinh mà tam phương chỉ ${nSatTp}` };
    let f = 1 + 0.1 * Math.max(0, e.sao.length - 1);
    const pt = (e.saoPhuTro || []).filter((s) => STAR_NAMES.includes(s) || s === 'Sát tinh');
    if (pt.length) {
      const have = pt.filter((s) => (s === 'Sát tinh' ? nSatTp > 0 : starsIn(sc).includes(s))).length;
      f *= 0.6 + 0.4 * (have / pt.length);
    }
    return { f: Math.round(f * 100) / 100, ly_do: '' };
  }

  function dkVerifiable(e, cung) {
    const dk = e.dieuKien || '';
    if (!dk) return true;
    const sc = scope(cung, e.pv);
    if (/sáng sủa/i.test(dk)) return e.sao.some((s) => ['Miếu', 'Vượng', 'Đắc'].includes(brightOf(sc, s)));
    if (/mờ ám/i.test(dk)) return e.sao.some((s) => brightOf(sc, s) === 'Hãm');
    const chis = dk
      .replace(/cung\s+(Mệnh|Thân)/gi, '')
      .match(/(Tý|Sửu|Dần|Mão|Thìn|Tỵ|Ngọ|Mùi|Thân|Dậu|Tuất|Hợi)/g);
    if (chis) return /tại/.test(dk) && chis.includes(P[cung].chi);
    if (/Tuổi|nữ|nam|Mệnh\s+(Kim|Mộc|Thủy|Hỏa|Thổ)|không gặp/i.test(dk)) return false;
    const mention = STAR_NAMES.filter((s) => dk.includes(s));
    return mention.every((s) => e.sao.includes(s));
  }

  function ungVien(cung) {
    const out = [];
    // (i) cách cục engine đặt tên
    for (const c of ls.cachCuc || []) {
      // "Thân" ở đây là cung AN Thân (vd Phủ Ấn Củng Thân), không phải tên một cung
      const cs = String(c.cung || '')
        .split('/')
        .map((k) => (k === 'Thân' ? THAN.ten : k));
      if (!cs.includes(cung)) continue;
      const m = ENGINE_META[c.ten];
      if (!m) {
        log(`[thiếu meta engine] ${c.ten}`);
        continue;
      }
      out.push({ nguon: 'engine', khoa: c.ten, ten: c.ten, tomTat: c.moTa, ...m, saoPhuTro: [] });
    }
    // (ii) mẫu CACH_CUC_DATA engine đã khớp (cachCucTungCung) ⇒ nối sang cach_cuc_all
    for (const line of (ls.cachCucTungCung || {})[cung] || []) {
      const { e } = joinCC(line, (x) =>
        String(x.cung)
          .split(',')
          .map((s) => s.trim())
          .some((k) => k === cung || (k === 'Thân' && P[cung].isThan)),
      );
      if (!e) continue;
      out.push({
        nguon: 'engine-mau',
        khoa: `${e.ten}|${e.cung}`,
        ten: e.ten,
        tomTat: e.tomTat,
        doManh: e.doManh,
        pv: e.phamVi,
        loai: e.loai,
        sao: e.sao,
        saoPhuTro: e.saoPhuTro,
        dieuKien: e.dieuKien,
        nguonSach: e.nguon,
      });
    }
    // (iii) phạm vi engine KHÔNG nạp (hoi_hop, giap_cung) — khớp sao trên vị trí engine đã an
    for (const e of CC_ALL) {
      if (!['hoi_hop', 'giap_cung'].includes(e.phamVi)) continue;
      if (
        !String(e.cung)
          .split(',')
          .map((s) => s.trim())
          .includes(cung)
      )
        continue;
      const sao = (e.sao || []).filter((s) => STAR_NAMES.includes(s) || /^Hóa /.test(s));
      if (!sao.length || sao.length !== e.sao.length) continue;
      const sc = scope(cung, e.phamVi);
      const hoaIn = sc.flatMap((c) => P[c].hoa.map((h) => 'Hóa ' + h.hoa));
      if (!sao.every((s) => starsIn(sc).includes(s) || hoaIn.includes(s))) continue;
      if (!dkVerifiable({ ...e, pv: e.phamVi }, cung)) continue;
      out.push({
        nguon: 'cach_cuc_all',
        khoa: `${e.ten}|${e.cung}`,
        ten: e.ten,
        tomTat: e.tomTat,
        doManh: e.doManh,
        pv: e.phamVi,
        loai: e.loai,
        sao: e.sao,
        saoPhuTro: e.saoPhuTro,
        dieuKien: e.dieuKien,
        nguonSach: e.nguon,
      });
    }
    const seen = new Set();
    return out
      .filter((x) => (seen.has(x.khoa) ? false : seen.add(x.khoa)))
      .map((x) => {
        const d = dacThu(x, cung);
        const diem = Math.round(x.doManh * (PV_HS[x.pv] || 0.6) * d.f * 100) / 100;
        return { ...x, dacThu: d.f, loai_bo: d.ly_do, diem };
      })
      .sort((a, b) => b.diem - a.diem);
  }

  function chonCach(cung) {
    const all = ungVien(cung);
    const ok = all.filter((x) => x.diem > 0);
    const topTot = ok.find((x) => x.loai === 'tốt');
    const topXau = ok.find((x) => x.loai === 'xấu');
    let than = [],
      lat = null;
    if (topTot && topXau && topTot.diem >= NGUONG && topXau.diem >= NGUONG) {
      const [a, b] = topTot.diem >= topXau.diem ? [topTot, topXau] : [topXau, topTot];
      than = [a];
      lat = b;
    } else if (ok.length) {
      than = [ok[0]];
    }
    if (than.length) {
      const a = than[0];
      // khối thứ hai: cùng chiều, đủ mạnh, KHÔNG trùng ≥2 sao với khối đầu; hoặc một cách 'trung'
      // mạnh hơn cả khối đầu
      const second =
        ok.find(
          (x) =>
            x !== a &&
            x !== lat &&
            x.loai === a.loai &&
            x.diem >= Math.max(1.2, a.diem * 0.6) &&
            x.sao.filter((s) => a.sao.includes(s)).length < 2,
        ) || ok.find((x) => x !== a && x !== lat && x.loai === 'trung' && x.diem > a.diem);
      if (second) than.push(second);
    }
    return { all, than, lat };
  }

  // ── Câu lật ─────────────────────────────────────────────────
  function latRules(cung, sel) {
    const x = P[cung];
    const out = [];
    const tot = sel.than.find((c) => c.loai === 'tốt');
    // R1: cách tốt mạnh + Hóa Kỵ / sát tinh mạnh cùng cung hoặc tam phương
    if (tot && tot.diem >= NGUONG) {
      const ky = x.hoa.find((h) => h.hoa === 'Kỵ');
      const satDong = x.sat;
      const tp = starsIn(scope(cung, 'tam_hop'));
      const satTp = LUC_SAT.filter((s) => tp.includes(s));
      let ly = null;
      if (ky) ly = { loai: 'ky_dong_cung', sao: ky.sao };
      else if (satDong.length) ly = { loai: 'sat_dong_cung', sao: satDong.map((s) => s.ten).join(', ') };
      else if (satTp.length >= 3) ly = { loai: 'sat_tam_phuong', sao: satTp.join(', ') };
      if (ly)
        out.push({
          luat: 'R1',
          key: `R1|${ly.loai}`,
          slots: { cach: tot.ten, sao_xau: ly.sao },
          chu_de: ly.sao.split(', ').map((t) => (ly.loai === 'ky_dong_cung' ? 'Hóa Kỵ' : t)),
          cuc: 'xấu',
        });
    }
    // R3: chính tinh miếu/vượng gặp Tuần/Triệt đồng cung
    const mv = x.chinh.filter((s) => ['Miếu', 'Vượng'].includes(s.sang));
    if (mv.length && (x.tuan || x.triet)) {
      out.push({
        luat: 'R3',
        key: `R3|${x.triet ? 'Triệt' : 'Tuần'}`,
        slots: {
          sao: mv.map((s) => s.ten).join(', '),
          do_sang: [...new Set(mv.map((s) => sangTxt(s.sang)))].join('/'),
          tt: x.triet ? 'Triệt' : 'Tuần',
        },
        chu_de: [x.triet ? 'Triệt' : 'Tuần'],
        cuc: 'xấu',
      });
    }
    // R4: top tốt và top xấu cùng vượt ngưỡng
    if (sel.lat)
      out.push({
        luat: 'R4',
        key: `R4|${sel.lat.loai === 'tốt' ? 'tot' : 'xau'}`,
        slots: { cach: sel.lat.ten },
        cach: sel.lat,
        chu_de: (TV.cach_cuc[sel.lat.khoa] || {}).chu_de || [sel.lat.ten],
        cuc: sel.lat.loai,
      });
    return out; // khử trùng + trần 1 câu lật đứng riêng làm ở bước dựng cung
  }

  // ── Hook cuối phần ──────────────────────────────────────────
  const SEL = {};
  function hookFor(cung) {
    const x = P[cung];
    const done = THU_TU_CUNG.slice(0, THU_TU_CUNG.indexOf(cung) + 1);
    const cands = [...x.tamHop.map((c) => ({ c, qh: 'tam_hop' })), { c: x.xung, qh: 'xung_chieu' }]
      .map((o) => ({
        ...o,
        tin_hieu: Math.abs(P[o.c].w) + 0.5 * (SEL[o.c]?.than[0]?.diem || 0),
        sau: !done.includes(o.c),
      }))
      .sort((a, b) => b.sau - a.sau || b.tin_hieu - a.tin_hieu);
    const t = cands[0];
    return { ...t, key: `${t.qh}|${t.c}|${P[t.c].bac}` };
  }
  for (const c of THU_TU_CUNG) SEL[c] = chonCach(c);

  // ── Dựng bản luận, theo CHƯƠNG ──────────────────────────────
  const DV = (ls.daiVans || []).slice(0, 9);
  const khung = khungChuong(NAM_XEM, DV, locale);
  const CH = {};
  let out = [];
  const batDau = (n) => {
    out = CH[n] = [];
    CUR_CH = n;
  };
  const chuCJK = L.nganSach.tach === 'chu'; // ja/zh: không có khoảng trắng giữa từ — đếm theo chữ
  const wc = (s) =>
    chuCJK
      ? (s.match(/\p{L}/gu) || []).length
      : s
          .replace(/[#*_>|`[\]()]/g, ' ')
          .split(/\s+/)
          .filter(Boolean).length;
  const fired = { lat: [], hook: [] };

  const napHanh = ls.napAmHanh;
  const cucHanh = (String(ls.cuc).match(/(Kim|Mộc|Thủy|Hỏa|Thổ)/) || [])[1];
  const menhCuc =
    napHanh === cucHanh
      ? 'dong'
      : SINH[napHanh] === cucHanh
        ? 'menh_sinh_cuc'
        : SINH[cucHanh] === napHanh
          ? 'cuc_sinh_menh'
          : KHAC[napHanh] === cucHanh
            ? 'menh_khac_cuc'
            : 'cuc_khac_menh';
  const ttNhom = (re) => {
    const m = lasoText.match(re);
    return m ? m[1] : null;
  };
  const nhomMenh = ttNhom(/Vòng Thái Tuế tại Mệnh: [^(]+\(Nhóm (\d)/);
  const nhomThan = ttNhom(/Vòng Thái Tuế tại Thân[^:]*: [^(]+\(Nhóm (\d)/);
  // độ sáng / nhãn xu hướng của engine → chữ của locale (thiếu mục thì chữ engine viết thường)
  const sangTxt = (b) => {
    if (!b) return '';
    const t = ten(b, 'sang'); // bảng thuật ngữ chung trước, rồi bảng khung, rồi chữ engine viết thường
    return t !== b ? t : (L.sang[b] ?? b.toLowerCase());
  };
  const bacTxt = (b) => L.bac[b] ?? b.toLowerCase();
  const chinhTxt = (x) =>
    x.chinh.length
      ? x.chinh
          .map((s) =>
            L.chinhTinh({
              ten: ten(s.ten, 'sao'),
              sang: sangTxt(s.sang),
              hoa: s.hoa,
              hoaTen: s.hoa ? ten('Hóa ' + s.hoa, 'sao') : '',
            }),
          )
          .join(L.sepDs)
      : L.voChinhDieu;

  function nenKey(cung) {
    const x = P[cung];
    if (x.chinh.length)
      return `${cung}|${x.chinh
        .map((s) => s.ten)
        .sort()
        .join('+')}|${x.chi}`;
    const xc = P[x.xung];
    return `${cung}|VCD(${xc.chinh
      .map((s) => s.ten)
      .sort()
      .join('+')} @${xc.chi})|${x.chi}`;
  }
  // Khoá biến điệu của một cung. Tứ hoá/sát/Tuần/Triệt × cung (gốc); tầng sau chỉ tra khi có khối.
  function bienDieuKeys(cung) {
    const x = P[cung];
    const ks = [];
    for (const h of x.hoa.filter((h) => h.hoa === 'Kỵ')) ks.push(`hoa|Kỵ|${h.sao}|${cung}`);
    for (const s of x.sat) ks.push(`sat|${s.ten}|${cung}`);
    if (x.triet) ks.push(`tt|Triệt|${cung}`);
    if (x.tuan) ks.push(`tt|Tuần|${cung}`);
    for (const h of x.hoa.filter((h) => h.hoa !== 'Kỵ')) ks.push(`hoa|${h.hoa}|${h.sao}|${cung}`);
    return ks;
  }
  // Thứ tự tra: cụ thể → chung. Cung VÔ CHÍNH DIỆU (cung trống chính tinh) thì tra tầng "VCD"
  // TRƯỚC — cổ thư coi Tuần/Triệt/Không ở cung trống là cứu giải, không phải xấu (chunks_all
  // #83; cach_cuc_all: "Vô Chính diệu có Tuần, Triệt án ngữ", "Mệnh vô chính diệu đắc tam không").
  // Khoá `*` thay cho tên Tuần/Triệt (khối dùng chỗ trống {tt}).
  function traBienDieu(k, cung) {
    const x = P[cung];
    const [loai, ten] = k.split('|');
    const chuoi = [];
    if (x.vcd) {
      chuoi.push(`${k}|VCD|${x.chi}`, `${k}|VCD`);
      if (loai === 'tt') chuoi.push(`tt|*|${cung}|VCD`, `tt|*|VCD`);
    }
    chuoi.push(`${k}|${x.chi}`, k);
    for (const kk of chuoi)
      if (co_('bien_dieu', kk)) return { kk, b: blk('bien_dieu', kk), slots: { tt: ten, cung } };
    blk('bien_dieu', k); // ghi nhận THIẾU
    return null;
  }

  // ── Đại vận (engine) — dùng cho cả ô hỏi thời điểm lẫn chương đại vận ──
  const dvInfo = (dv) => ({
    tuoi: tuoiHien(dv.tuoiStart, dv.tuoiEnd),
    nam: L.khoang(AL.year + dv.tuoiStart - 1, AL.year + dv.tuoiEnd - 1),
    cung: ls.palaces[dv.cungIdx].cungName,
    diem: dv.scoring.tong,
  });
  // Đại vận "liên quan" một cung = đại vận đóng tại cung đó hoặc tam hợp với nó, trong khoảng
  // tuổi mà câu hỏi có nghĩa. 'dinh' → điểm CAO nhất; 'benh' → THẤP nhất; 'dinh_day' → cả hai.
  function dvThoiDiem(cung, td) {
    const rel = new Set([cung, ...P[cung].tamHop]);
    const rong = new Set([...rel, P[cung].xung]);
    const ds = DV.filter((dv) => dv.tuoiStart >= td.tuoi_min && dv.tuoiEnd <= td.tuoi_max);
    const by = (set) => ds.filter((dv) => set.has(ls.palaces[dv.cungIdx].cungName));
    const max = (a) => a.slice().sort((p, q) => q.scoring.tong - p.scoring.tong)[0];
    const min = (a) => a.slice().sort((p, q) => p.scoring.tong - q.scoring.tong)[0];
    if (td.kieu === 'benh') {
      const d = min(by(rel));
      return d ? Object.fromEntries(Object.entries(dvInfo(d)).map(([k, v]) => ['dv_' + k, v])) : null;
    }
    const d = max(by(rel));
    if (!d) return null;
    const o = Object.fromEntries(Object.entries(dvInfo(d)).map(([k, v]) => ['dv_' + k, v]));
    if (td.kieu === 'dinh_day') {
      const day = min(by(rong).filter((x) => x !== d)) || min(ds.filter((x) => x !== d));
      // "đáy" phải THẤP hơn "đỉnh" — không thì chỉ còn phía đỉnh (khối dùng biến thể co_dv_mot)
      if (!day || day.scoring.tong >= d.scoring.tong) return o;
      Object.assign(o, Object.fromEntries(Object.entries(dvInfo(day)).map(([k, v]) => ['day_' + k, v])));
    }
    return o;
  }

  // ═══ Chương 1 — Tổng quan ═══════════════════════════════════
  batDau(1);
  const dongDuKien = L.dongDuKien({
    ngay: AL.day,
    thang: AL.month,
    can: ten(conv.canNam, 'can'),
    chi: ten(conv.chiNam, 'chi'),
    hanh: ten(napHanh, 'hanh'),
    cuc: ten(ls.cuc, 'cuc'),
    menhChi: ten(MENH.chi, 'chi'),
    menhChinh: chinhTxt(MENH),
    thanCung: ten(THAN.ten, 'cung'),
    thanChi: ten(THAN.chi, 'chi'),
    thanChinh: chinhTxt(THAN),
    namXem: NAM_XEM,
  });
  out.push(dongDuKien);
  {
    const nenM = blk('nen', nenKey('Mệnh'));
    const para = [];
    if (nenM) {
      const moM = nenM.mo && nenM.mo[TONE[MENH.bac]];
      if (moM) para.push(chon(moM, 'mo|Mệnh'));
      else log(`[thiếu câu mở giọng ${TONE[MENH.bac]}] ${nenKey('Mệnh')}`);
    }
    const tc = blk('tong_quan', `than_cu|${THAN.ten}`);
    if (tc) para.push(co(fill(tc.van)));
    out.push(para.join(L.noiCau));
    const mc = blk('tong_quan', `menh_cuc|${menhCuc}`);
    const tt = nhomMenh ? blk('tong_quan', `thai_tue|Mệnh|nhom${nhomMenh}`) : null;
    out.push(
      [mc && co(fill(mc.van, { menh: napHanh, cuc: ls.cuc })), tt && co(fill(tt.van))]
        .filter(Boolean)
        .join(L.noiCau),
    );
    // R2: Mệnh – Thân lệch ≥ 2 bậc
    const gap = BAC[MENH.bac] - BAC[THAN.bac];
    if (Math.abs(gap) >= 2) {
      const k = gap > 0 ? 'R2|menh_hon_than' : 'R2|than_hon_menh';
      const b = blk('lat', k);
      if (b) {
        out.push(
          chon(b.van, k, {
            bac_menh: bacTxt(MENH.bac),
            bac_than: bacTxt(THAN.bac),
            cung_than: THAN.ten,
          }),
        );
        fired.lat.push({ cung: 'Tổng quan', luat: k });
      }
    }
    const tn = nhomThan ? blk('tong_quan', `thai_tue|Thân|nhom${nhomThan}`) : null;
    if (tn) out.push(co(fill(tn.van)));
  }

  // ═══ Chương 2–13 — 12 cung ══════════════════════════════════
  const CUNG_LOG = {};
  const DA_IN = {}; // khoá cách cục → cung đã in toàn văn
  const THOI_DIEM_LOG = [];
  const TOP_GIU = {};
  const doiCuc = (a, b) => (a === 'tốt' && b === 'xấu') || (a === 'xấu' && b === 'tốt');
  const tenU = (u) => (u.kieu === 'cach' ? u.c.ten : u.kieu === 'lat' ? u.l.key : u.key);
  const chuDeCua = (b, slots) => (b.chu_de || []).map((t) => fill(t, slots));
  function latClause(u) {
    if (u.kieu === 'cach') return u.b.lat ? fill(u.b.lat) : null;
    if (u.kieu === 'lat') {
      if (u.l.luat === 'R4') {
        const cb = TV.cach_cuc[u.l.cach.khoa];
        return cb && cb.lat ? fill(cb.lat) + ` *(${ten(u.l.cach.ten, 'cach')})*` : null;
      }
      return u.b.lat_ngan ? fill(u.b.lat_ngan, u.l.slots) : null;
    }
    return u.b.lat_ngan ? fill(u.b.lat_ngan, u.slots) : null;
  }
  for (const [ci, cung] of THU_TU_CUNG.entries()) {
    batDau(2 + ci);
    const x = P[cung];
    const sel = SEL[cung];
    const nen = blk('nen', nenKey(cung));
    // ① dựng đơn vị: cách cục (300+điểm) > câu lật (200+) > biến điệu (100−thứ tự)
    const units = [];
    for (const c of sel.than) {
      const b = blk('cach_cuc', c.khoa);
      if (b)
        units.push({
          kieu: 'cach',
          prio: 300 + c.diem,
          chu_de: b.chu_de || [c.ten],
          cuc: c.loai,
          b,
          c,
        });
    }
    for (const l of latRules(cung, sel)) {
      const b = blk('lat', l.key);
      if (b) units.push({ kieu: 'lat', prio: 200 + UT_LAT[l.luat], chu_de: l.chu_de, cuc: l.cuc, b, l });
    }
    bienDieuKeys(cung).forEach((k, i) => {
      const r = traBienDieu(k, cung);
      if (r)
        units.push({
          kieu: 'bd',
          prio: 100 - i,
          chu_de: chuDeCua(r.b, r.slots).length ? chuDeCua(r.b, r.slots) : [r.kk],
          cuc: r.b.cuc || 'trung',
          b: r.b,
          key: r.kk,
          slots: r.slots,
        });
    });
    units.sort((a, b) => b.prio - a.prio);
    // ② khử trùng chủ đề: mỗi chủ đề nói MỘT lần trong cung
    const giu = [];
    const boU = [];
    const deDaLat = new Set();
    for (const u of units) {
      const k = giu.find((g2) => g2.chu_de.some((t) => u.chu_de.includes(t)));
      if (!k) {
        if (u.kieu === 'lat' && giu.some((g2) => g2.kieu === 'lat')) {
          boU.push(`${tenU(u)} → bỏ, cung đã có một câu lật đứng riêng`);
          continue;
        }
        giu.push(u);
        if (u.kieu === 'lat') u.chu_de.forEach((t) => deDaLat.add(t));
        continue;
      }
      const clause = latClause(u);
      if (doiCuc(k.cuc, u.cuc) && !k.gan && !u.chu_de.some((t) => deDaLat.has(t)) && clause) {
        k.gan = { u, clause };
        u.chu_de.forEach((t) => deDaLat.add(t));
        boU.push(`${tenU(u)} → thành câu lật gắn vào ${tenU(k)} (ngược cực)`);
      } else boU.push(`${tenU(u)} → bỏ, trùng chủ đề [${u.chu_de.join(', ')}] với ${tenU(k)}`);
    }
    const cachGiu = giu.filter((u) => u.kieu === 'cach');
    const topB = cachGiu[0] ? cachGiu[0].b : null;
    TOP_GIU[cung] = cachGiu[0] ? cachGiu[0].c : null; // đại vận dùng cách cục ĐÃ QUA khử trùng
    const pq = blk('phan_quyet', `${cung}|${x.bac}`);
    out.push(
      L.dongCung({
        chi: ten(x.chi, 'chi'),
        laThan: x.isThan,
        laMenh: x.isMenh,
        chinh: chinhTxt(x),
        bac: bacTxt(x.bac),
      }),
    );
    if (pq)
      out.push(
        `**${co(fill(topB && topB.y_chinh ? pq.co_cach : pq.khong_cach, { y_chinh: topB ? topB.y_chinh : '' }))}**`,
      );
    if (nen) {
      const mo = nen.mo && nen.mo[TONE[x.bac]];
      if (mo) out.push(chon(mo, `mo|${cung}`));
      else log(`[thiếu câu mở giọng ${TONE[x.bac]}] ${nenKey(cung)}`);
      const qs = TV.cau_hoi[cung];
      nen.o.forEach((o, i) => {
        let t = o;
        if (typeof o !== 'string') {
          const slots = qs[i].thoi_diem ? dvThoiDiem(cung, qs[i].thoi_diem) : null;
          // biến thể theo điểm đại vận do engine chấm — thấp (<5) / cao (≥6) / chỉ có phía đỉnh
          let v = o.co_dv;
          if (slots && o.co_dv_thap && slots.dv_diem < 5) v = o.co_dv_thap;
          else if (slots && o.co_dv_cao && slots.dv_diem >= 6) v = o.co_dv_cao;
          else if (slots && o.co_dv_mot && slots.day_tuoi == null) v = o.co_dv_mot;
          t = slots ? fill(v, slots) : o.khong_dv;
          THOI_DIEM_LOG.push({ cung, o: qs[i].nhan, slots });
        }
        out.push(`**${qs[i].nhan}.** ${co(fill(t))}`);
      });
    }
    // Từ đây là các khối "động". `dau` = chưa có khối động nào in trước nó trong cung —
    // khối viết cho trường hợp đứng sau (mở bằng "Thêm…", "Có điều…") dùng bản `<f>_dau`.
    let dau = true;
    const gan = (u) =>
      u.gan
        ? L.noiCau +
          chon(TV.noi.gan_lat.van, `gan|${cung}|${tenU(u)}`, { clause: u.gan.clause }, { phu: true })
        : '';
    // cách cục
    for (const u of cachGiu) {
      if (DA_IN[u.c.khoa]) {
        const n = blk('noi', 'lap_lai_cach');
        if (n) {
          const t = chon(
            n.van,
            `lap|${cung}|${u.c.khoa}`,
            { cung_truoc: DA_IN[u.c.khoa], y_chinh: u.b.y_chinh, cach: u.c.ten },
            { phu: true },
          );
          if (t) {
            out.push(t + gan(u));
            dau = false;
          }
        }
        continue;
      }
      DA_IN[u.c.khoa] = cung;
      const vanC = vanVT(u.b, 'van', dau);
      out.push(
        chon(vanC, `cach|${cung}|${u.c.khoa}`, { pham_vi: L.pv[u.c.pv] }) +
          ` *(${ten(u.c.ten, 'cach')})*` +
          gan(u),
      );
      dau = false;
    }
    // biến điệu
    const bd = [];
    for (const u of giu.filter((u2) => u2.kieu === 'bd')) {
      const t = chon(vanVT(u.b, 'van', dau), `bd|${cung}|${u.key}`, u.slots) + gan(u);
      dau = false;
      bd.push(t);
    }
    if (bd.length) out.push(bd.join(L.noiCau));
    // câu lật đứng riêng
    for (const u of giu.filter((u2) => u2.kieu === 'lat')) {
      let ex = u.l.slots;
      if (u.l.luat === 'R4') {
        const cb = blk('cach_cuc', u.l.cach.khoa);
        ex = { ...u.l.slots, lat: cb ? fill(cb.lat) : '' };
      }
      out.push(chon(vanVT(u.b, 'van', dau), `lat|${cung}|${u.l.key}`, ex) + gan(u));
      dau = false;
      fired.lat.push({ cung, luat: u.l.key, dang: 'đứng riêng' });
    }
    for (const u of giu.filter((u2) => u2.gan))
      fired.lat.push({ cung, luat: tenU(u.gan.u), dang: `gắn vào ${tenU(u)}` });
    // hook
    const h = hookFor(cung);
    const hb = blk('hook', h.key);
    if (hb) {
      const t = chon(hb.van, `hook|${cung}`, { cung_dich: h.c }, { phu: true });
      if (t) {
        out.push(`→ ${t}`);
        fired.hook.push({ cung, ...h });
      }
    }
    const chuDeDem = {};
    for (const u of giu)
      for (const t of new Set([...u.chu_de, ...(u.gan ? u.gan.u.chu_de : [])]))
        chuDeDem[t] = (chuDeDem[t] || 0) + 1;
    CUNG_LOG[cung] = {
      nen: nenKey(cung),
      vcd: x.vcd,
      bac: x.bac,
      w: x.w,
      ung_vien: sel.all.map(
        (c) =>
          `${c.ten} [${c.loai}·${c.pv}·dm${c.doManh}·đt${c.dacThu}${c.loai_bo ? '·LOẠI:' + c.loai_bo : ''}] = ${c.diem}`,
      ),
      don_vi_giu: giu.map(
        (u) => `${u.kieu}:${tenU(u)} [${u.chu_de.join(', ')}]${u.gan ? ' + lật gắn: ' + tenU(u.gan.u) : ''}`,
      ),
      don_vi_bo: boU,
      chu_de_dem: chuDeDem,
      hook: `${h.qh} → ${h.c} (${P[h.c].bac})`,
    };
  }

  // ═══ Chương 14 — Tổng quan đại vận ═════════════════════════
  const DV_TQ_LOG = {};
  batDau(14);
  const tuoiXem = ls.tuoiXem;
  const dvKey = (dv) => `${dv.tuoiStart}-${dv.tuoiEnd}`;
  {
    const tong = DV.map((d) => d.scoring.tong);
    const mx = Math.max(...tong);
    const mn = Math.min(...tong);
    const iMax = tong.indexOf(mx);
    const iMin = tong.indexOf(mn);
    const tb = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    const xuHuong = tb(tong.slice(6)) - tb(tong.slice(0, 3));
    const bienDo = mx - mn;
    const hinh =
      bienDo < 2
        ? 'phang'
        : xuHuong >= 1.5
          ? 'tang'
          : xuHuong <= -1.5
            ? 'giam'
            : iMax >= 2 && iMax <= 6
              ? 'dinh_giua'
              : iMin >= 2 && iMin <= 6
                ? 'day_giua'
                : 'long_tung';
    const viTri = (dv) =>
      dv.tuoiEnd < tuoiXem ? 'qua_khu' : dv.tuoiStart <= tuoiXem ? 'dang_di' : 'tuong_lai';
    const tt = (dv) => ({
      tuoi: dvInfo(dv).tuoi,
      nam: dvInfo(dv).nam,
      cung: dvInfo(dv).cung,
      diem: dv.scoring.tong,
    });
    const dmax = DV[iMax];
    const dmin = DV[iMin];
    const hienTai = DV.find((d) => d.tuoiStart <= tuoiXem && tuoiXem <= d.tuoiEnd) || DV[0];
    const slotsChung = {
      max: mx,
      min: mn,
      dinh_tuoi: tt(dmax).tuoi,
      dinh_nam: tt(dmax).nam,
      dinh_cung: tt(dmax).cung,
      dinh_diem: mx,
      day_tuoi: tt(dmin).tuoi,
      day_nam: tt(dmin).nam,
      day_cung: tt(dmin).cung,
      day_diem: mn,
      hien_tuoi: tt(hienTai).tuoi,
      hien_nam: tt(hienTai).nam,
      hien_cung: tt(hienTai).cung,
      hien_diem: tt(hienTai).diem,
    };
    out.push(
      `| ${L.bangDaiVan.cot.join(' | ')} |\n|---|---|---|---|---|\n` +
        DV.map(
          (d, i) =>
            `| ${i + 1}${d === hienTai ? L.bangDaiVan.dangDi : ''} | ${dvInfo(d).tuoi} | ${dvInfo(d).nam} | ${ten(dvInfo(d).cung, 'cung')} | ${d.scoring.tong} |`,
        ).join('\n'),
    );
    const parts = [];
    const mo = blk('dv_tq', `hinh|${hinh}`);
    if (mo) parts.push(chon(mo.van, `dvtq|hinh|${hinh}`, slotsChung));
    if (hinh !== 'phang') {
      const bd = blk('dv_tq', `dinh|${viTri(dmax)}`);
      if (bd) parts.push(chon(bd.van, `dvtq|dinh|${viTri(dmax)}`, slotsChung));
      if (iMin !== iMax) {
        const bn = blk('dv_tq', `day|${viTri(dmin)}`);
        if (bn) parts.push(chon(bn.van, `dvtq|day|${viTri(dmin)}`, slotsChung));
      }
    }
    const mucHT = tt(hienTai).diem >= 6 ? 'cao' : tt(hienTai).diem >= 4 ? 'vua' : 'thap';
    // vận đang đi trùng đỉnh/đáy thì câu đỉnh/đáy đã nói rồi — không nói lại
    if (hinh === 'phang' || (hienTai !== dmax && hienTai !== dmin)) {
      const bh = blk('dv_tq', `dang_di|${mucHT}`);
      if (bh) parts.push(chon(bh.van, `dvtq|dang_di|${mucHT}`, slotsChung));
    }
    out.push(parts.join(L.noiCau));
    DV_TQ_LOG.hinh = hinh;
    DV_TQ_LOG.dinh = `${dvKey(dmax)} (${mx}) ${viTri(dmax)}`;
    DV_TQ_LOG.day = `${dvKey(dmin)} (${mn}) ${viTri(dmin)}`;
    DV_TQ_LOG.hien_tai = `${dvKey(hienTai)} (${tt(hienTai).diem}) ${mucHT}`;
    DV_TQ_LOG.xu_huong = Math.round(xuHuong * 100) / 100;
  }

  // ═══ Chương 15–23 — 9 đại vận ═══════════════════════════════
  const DV_LOG = [];
  const BO_DA_IN = new Set();
  const vhPick = (p) => {
    const lines = E.matchVanHanData(p.raw, { napAmHanh: ls.napAmHanh, menhPalace: MENH.raw }, birth.gender);
    const cands = [];
    for (const line of lines) {
      const { e } = joinCC(line, (x) => x.cung === 'Vận Hạn');
      if (!e) continue;
      const d = dacThu({ ...e, pv: 'dong_cung' }, p.ten);
      if (d.f === 0) {
        cands.push({ ten: e.ten, loai: e.loai, diem: 0, bo: d.ly_do });
        continue;
      }
      cands.push({ ten: e.ten, loai: e.loai, diem: Math.round(e.doManh * d.f * 100) / 100 });
    }
    return cands;
  };
  DV.forEach((dv, i) => {
    batDau(15 + i);
    const p = P[ls.palaces[dv.cungIdx].cungName];
    const sc = dv.scoring;
    const nam0 = AL.year + dv.tuoiStart - 1,
      nam1 = AL.year + dv.tuoiEnd - 1;
    const dangDi = ls.daiVanHienTai && ls.daiVanHienTai.cungIdx === dv.cungIdx;
    const gd = giaiDoan(dv.tuoiStart, dv.tuoiEnd);
    const parts = [];
    const them = (b, ten, seed, extra, field = 'van', hopField = 'giai_doan', phu = false) => {
      if (!b) return;
      const f = parts.length === 0 && b[field + '_dau'] != null ? field + '_dau' : field;
      const v = theoGD(b[f], gd, b[hopField], `${ten} @${dv.tuoiStart}-${dv.tuoiEnd}`);
      if (v) {
        const t = chon(v, seed, extra, { phu });
        if (t) parts.push(t);
      }
    };
    them(blk('dai_van', `cung|${p.ten}`), `cung|${p.ten}`, `dvc|${i}`);
    them(blk('dai_van', `flag|${sc.flag}`), `flag|${sc.flag}`, `flag|${i}`, { tong: sc.tong });
    const boK = `bo|${sc.nhanHoa.boMenh}>${sc.nhanHoa.boVan}`;
    if (!BO_DA_IN.has(boK)) {
      them(blk('dai_van', boK), boK, `bo|${i}`, {}, 'van', 'giai_doan', true);
      BO_DA_IN.add(boK);
    }
    const topC = TOP_GIU[p.ten];
    const tcb = topC ? blk('cach_cuc', topC.khoa) : null;
    if (tcb && tcb.y_dv) them(tcb, `y_dv|${topC.ten}`, `ydv|${i}`, {}, 'y_dv', 'giai_doan_y_dv', true);
    const vh = vhPick(p).filter((v) => v.diem > 0);
    const tot = vh.filter((v) => v.loai === 'tốt').sort((a, b) => b.diem - a.diem)[0];
    const xau = vh.filter((v) => v.loai !== 'tốt').sort((a, b) => b.diem - a.diem)[0];
    const order = sc.flag === '🔴' ? [xau, tot] : [tot, xau];
    for (const v of order.filter(Boolean))
      them(blk('dai_van', `vh|${v.ten}`), `vh|${v.ten}`, `vh|${i}|${v.ten}`);
    out.push(
      L.dongDaiVan({
        tuoi: tuoiHien(dv.tuoiStart, dv.tuoiEnd),
        nam: L.khoang(nam0, nam1),
        cung: ten(p.ten, 'cung'),
        chi: ten(p.chi, 'chi'),
        tong: sc.tong,
        dangDi,
      }),
    );
    out.push(parts.join(L.noiCau));
    DV_LOG.push({
      tuoi: `${dv.tuoiStart}-${dv.tuoiEnd}`,
      cung: p.ten,
      tong: sc.tong,
      flag: sc.flag,
      bo: boK,
      vh_ung_vien: vhPick(p),
      giai_doan: gd,
      vh_chon: order.filter(Boolean).map((v) => v.ten),
    });
  });

  // Chương 24 (năm xem / Lưu Niên) đã bỏ khỏi báo cáo (Henry chốt 2026-12-06): báo cáo còn 23 chương,
  // khối tầng `nam_xem` không còn được đọc nên không tính vào `thieu`.

  // ═══ Gói kết quả ════════════════════════════════════════════
  const chapters = khung.map((k) => ({
    n: k.n,
    key: k.key,
    title: k.title,
    markdown: (CH[k.n] || []).join('\n\n').trim(),
  }));
  const tieuDe = L.tieuDe({
    gioiTinh: L.gioiTinh[birth.gender],
    ngay: L.ngayDuong(birth.day, birth.month, birth.year),
    gio: ten(CHI[gioIdx], 'chi'),
  });
  const md = chuongRaMarkdown({ tieu_de: tieuDe }, chapters);

  // Kiểm câu lặp NGUYÊN VĂN (bỏ dòng tiêu đề/chú thích dữ kiện)
  const RE_DONG_DAU = new RegExp(
    `^\\*(${L.dongCungTienTo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|Giáp|Ất|Bính|Đinh|Mậu|Kỷ|Canh|Tân|Nhâm|Quý)`,
  );
  const cau = md
    .split('\n')
    .filter(
      (l) => l && !l.startsWith('#') && !l.startsWith('>') && !l.startsWith('|') && !RE_DONG_DAU.test(l),
    )
    .join(' ')
    .replace(/\*\([^)]*\)\*/g, '')
    .split(/(?<=[.!?])\s+|(?<=[。！？])/u)
    .map((c) => c.replace(/[*→]/g, '').trim())
    .filter((c) => (chuCJK ? c.length >= 8 : c.split(/\s+/).length >= 4));
  const demCau = {};
  for (const c of cau) demCau[c] = (demCau[c] || 0) + 1;
  const cauLap = Object.entries(demCau).filter(([, n]) => n > 1);
  const tk = B.thongKe(60);
  const soChu = chapters.reduce((s, c) => s + wc(c.markdown), 0);

  const meta = {
    phien_ban: 'v4',
    ...(locale === 'vi' ? {} : { locale }), // vi: meta y hệt trước khi có locale (mẫu library/docs/mau-v4 so từng byte)
    tieu_de: tieuDe,
    gioi_tinh: birth.gender,
    nhap: ns.goc,
    noi_sinh: ns.noiSinh,
    tz: ns.tz,
    engine: {
      ngay: ns.ngay,
      thang: ns.thang,
      nam: ns.nam,
      gio: ns.gio,
      phut: ns.phut,
      lich: ns.lich,
      gio_chi: CHI[gioIdx],
    },
    am_lich: {
      ngay: AL.day,
      thang: AL.month,
      nam: AL.year,
      can_chi_nam: `${conv.canNam} ${conv.chiNam}`,
    },
    ban_menh: napHanh,
    cuc: ls.cuc,
    menh: { cung_chi: MENH.chi, chinh_tinh: chinhTxt(MENH) },
    than: { cung: THAN.ten, chi: THAN.chi, chinh_tinh: chinhTxt(THAN) },
    nam_xem: NAM_XEM,
    tuoi_xem: ls.tuoiXem,
    thong_ke: {
      so_chu: soChu,
      so_khoi_dung: USED.size,
      thieu: new Set(MISSING).size,
      cau_lap_nguyen_van: cauLap.length,
      cum_vuot_ngan_sach: tk.so_vuot,
      cau_phu_bi_bo: DA_BO.length,
    },
  };
  const report = {
    // app-tuvi: văn bản lá số engine dựng (formatLaSoV2) — để route đối chiếu với lá số client đã hiển thị.
    laso_text: lasoText,
    cau_lap_nguyen_van: cauLap,
    ngan_sach: tk,
    cau_phu_bi_bo: DA_BO,
    loc_tuoi: LOC_TUOI,
    o_thoi_diem: THOI_DIEM_LOG,
    so_chu: soChu,
    so_khoi_dung: USED.size,
    khoi_dung: [...USED].sort(),
    khoi_chuong: Object.fromEntries([...USED_CH].sort().map(([k, v]) => [k, [...v].sort((a, b) => a - b)])),
    thieu: [...new Set(MISSING)],
    cung: CUNG_LOG,
    dai_van_tong_quan: DV_TQ_LOG,
    dai_van: DV_LOG,
    lat: fired.lat,
    hook: fired.hook.map((h) => `${h.cung} → ${h.qh} ${h.c} [${h.key}]`),
    ghi_chu: LOG,
  };
  if (opts.debug) report.manh = B.manh;
  return { meta, chapters, report };
}

/** Ghép kết quả `compose` thành một file Markdown (có tiêu đề chương). */
export function dungMarkdown(result) {
  return chuongRaMarkdown(result.meta, result.chapters);
}
