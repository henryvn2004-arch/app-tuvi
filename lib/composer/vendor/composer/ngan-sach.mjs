// ============================================================
// composer/ngan-sach.mjs — bộ dò LẶP Ý theo cụm từ + NGÂN SÁCH cụm.
//
// Đơn vị là ÂM TIẾT (một "từ" cách bằng khoảng trắng trong chữ Việt). Đếm n-gram 2–5 âm
// tiết trong MỘT bản. Có hai loại trần:
//   • danh sách cụm "đắt" (`cum`): mỗi cụm một trần riêng, cụm có thể chỉ một âm tiết
//     ("sách" — khối nào cũng muốn viện sách);
//   • trần chung (`chung`): mọi n-gram khác (n = 2..5) — KHÔNG tính cụm chỉ gồm từ chức năng
//     ở hai đầu ("của anh", "là một") và KHÔNG tính tên sao/cung/chi do engine điền, vì đó
//     là dữ liệu chứ không phải lặp văn.
// Một "mảnh" văn (câu/đoạn) được tách câu theo dấu câu trước khi lấy n-gram, nên n-gram
// không bao giờ vắt qua dấu câu.
//
// Dùng hai chiều: (1) khi ghép — `vuot(text)` cho biết thêm đoạn này sẽ làm vượt trần bao
// nhiêu lượt, bộ ghép chọn biến thể ít vượt nhất hoặc bỏ câu phụ; (2) sau khi ghép —
// `thongKe()` đếm lại từ đầu trên đúng các mảnh đã in.
//
// THEO LOCALE (composer/locale/<mã>.mjs, trường `nganSach`): trần mặc định/ trong thư viện được nhân `heSo` để bản dài
// hơn/ngắn hơn vi không bị cắt sai. `heSo = heSoKyTu × 4,3 / kyTuMoiToken`: `heSoKyTu` là số đo pilot (độ dài KÝ TỰ so với
// vi: en ×1,29, ja ×0,50 …), nhưng trần đếm TOKEN (âm tiết/từ/chữ) nên đổi qua số ký tự trung bình mỗi token
// (vi 4,3 · en 5,7 · ja/zh 2 vì tách từng chữ). Tiếng Nhật/Trung không có khoảng trắng: `tach: 'chu'` (mỗi chữ một token) và
// `donVi: 2` (n-gram "n âm tiết" = 2n chữ). Thư viện đã tự hiệu chỉnh trần cho locale thì ghi `da_hieu_chinh: true` trong
// `_ngan_sach` để KHÔNG nhân thêm. Locale mặc định 'vi': heSo = 1, đầu ra y hệt trước khi có bảng locale.
// ============================================================
import { layBang } from './locale/index.mjs';

const KY_TU_VI = 4.3; // ký tự trung bình một âm tiết tiếng Việt (kể cả dấu cách)

const RONG = Object.freeze({
  // trần chung theo độ dài n-gram — hiệu chỉnh trên 4 lá số v3 (xem bao-cao.md, mục v4)
  chung: { 2: 7, 3: 4, 4: 3, 5: 3 },
});

// Từ chức năng (theo locale): n-gram mà đầu HOẶC cuối là một từ này không được tính (cụm cụt như "của anh").
const tuChucNangCua = (cfg) => new Set(cfg.tuChucNang.split(' ').filter(Boolean));

const CHI_CAT = /[.!?;:,()[\]{}“”"*#|>→←·—–\-\n\r\t/=+<、。，．；：！？「」『』（）〈〉《》【】～…・〜]|\d+/g;

/**
 * Bộ lọc ngắt: `entities` = tên riêng engine điền (sao/cung/chi — phân biệt hoa/thường);
 * `chuDe` = từ chủ đề hiển nhiên lặp lại (cha mẹ, vợ chồng… — không phân biệt hoa/thường).
 * Chỗ khớp được thay bằng dấu ngắt để n-gram không đi qua chúng.
 */
export function dungBoLoc(entities, chuDe = [], tuGhep = [], bien = '\\p{L}') {
  // `bien` = lớp chữ làm ranh giới từ. vi: mọi chữ cái. ja/zh: chỉ chữ Latin (tên sao/cung engine viết Latin dính liền chữ Hán).
  const re = (ds, flags) => {
    const u = [...new Set(ds)].sort((a, b) => b.length - a.length);
    if (!u.length) return null;
    const esc = u.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`(?<![${bien}])(?:${esc.join('|')})(?![${bien}])`, flags);
  };
  const a = re(entities, 'gu');
  const b = re(chuDe, 'giu');
  // từ ghép chứa âm tiết gốc của một cụm đắt ("ngân sách", "sổ sách" chứa "sách") — nối bằng ‿
  // để thành MỘT âm tiết khi đếm, không bị tính vào cụm "sách"
  const g = re(tuGhep, 'giu');
  if (!a && !b && !g) return null;
  return (t) => {
    if (g) t = t.replace(g, (m) => m.replace(/ /g, '‿'));
    if (a) t = t.replace(a, '|');
    if (b) t = t.replace(b, '|');
    return t;
  };
}

const VI = layBang('vi').nganSach;
const chuanHoa = (s, cfg = VI) => tachAmTiet(s, null, cfg).flat().join(' ');

export function tachAmTiet(text, boLoc, cfg = VI) {
  let t = String(text).normalize('NFC');
  if (boLoc) t = boLoc(t);
  const out = [];
  for (const seg of t.split(CHI_CAT)) {
    const low = seg.toLocaleLowerCase(cfg.chuThuong);
    const toks = low.match(cfg.tach === 'chu' ? /\p{L}/gu : /[\p{L}‿]+/gu);
    if (toks && toks.length) out.push(toks);
  }
  return out; // mảng các đoạn-không-dấu-câu, mỗi đoạn là mảng âm tiết (ja/zh: mảng chữ)
}

/** Mọi n-gram (n = nMin..nMax, mỗi "âm tiết" = `donVi` token) của text: Map<cụm, số lần>. */
function ngramCua(text, boLoc, nMin, nMax, locChung, cfg, tcn, donVi = 1) {
  const m = new Map();
  for (const toks of tachAmTiet(text, boLoc, cfg)) {
    for (let n = nMin; n <= nMax; n++) {
      const len = n * donVi;
      for (let i = 0; i + len <= toks.length; i++) {
        if (locChung && (tcn.has(toks[i]) || tcn.has(toks[i + len - 1]))) continue;
        const k = toks.slice(i, i + len).join(' ');
        m.set(k, (m.get(k) || 0) + 1);
      }
    }
  }
  return m;
}

export class NganSach {
  /**
   * @param cauHinh { chung?: {2,3,4,5}, cum?: {"giữ giấy tờ": 2, "sách": 10, …} }
   * @param entities mảng tên riêng cần bỏ qua (sao, cung, chi)
   * @param locale mã locale của văn đang đếm (mặc định 'vi'); quyết định cách tách token và hệ số trần
   */
  constructor(cauHinh = {}, entities = [], locale = 'vi') {
    const cfg = (this.cfg = layBang(locale).nganSach);
    this.locale = locale;
    this.tcn = tuChucNangCua(cfg);
    this.donVi = cfg.donVi || 1;
    const heSo = cauHinh.da_hieu_chinh ? 1 : (cfg.heSoKyTu * KY_TU_VI) / cfg.kyTuMoiToken;
    const nhan = (v) => (heSo === 1 ? v : Math.max(1, Math.round(v * heSo)));
    this.heSo = heSo;
    this.chungGoc = { ...RONG.chung, ...(cauHinh.chung || {}) };
    this.chung = Object.fromEntries(Object.entries(this.chungGoc).map(([n, v]) => [n, nhan(v)]));
    this.cumGoc = {};
    this.cum = {};
    for (const [k, v] of Object.entries(cauHinh.cum || {})) {
      if (k.startsWith('_')) continue;
      this.cumGoc[chuanHoa(k, cfg)] = v;
      this.cum[chuanHoa(k, cfg)] = nhan(v);
    }
    this.cumMax = Math.max(1, ...Object.keys(this.cum).map((k) => k.split(' ').length));
    // Luật thay từ đồng nghĩa: { mau: <regex nguồn>, dung: ["sách", "cổ thư", …] }
    this.thayThe = (cauHinh.thay_the || [])
      .filter((r) => r && r.mau)
      .map((r) => ({ re: new RegExp(r.mau, 'gu'), dung: r.dung.map((d) => chuanHoa(d, cfg)) }));
    this.boLoc = dungBoLoc(
      entities,
      cauHinh.chu_de || [],
      cauHinh.tu_ghep || [],
      cfg.tach === 'chu' ? '\\p{Script=Latin}' : '\\p{L}',
    );
    // n-gram con của một cụm đắt thì thuộc trần của cụm đó, không tính vào trần chung
    this.con = new Set();
    for (const k of Object.keys(this.cum)) {
      const w = k.split(' ');
      for (let i = 0; i < w.length; i++)
        for (let j = i + 2; j <= w.length; j++) if (j - i < w.length) this.con.add(w.slice(i, j).join(' '));
    }
    this.dem = new Map(); // cụm → số lần đã in (cả cụm đắt lẫn n-gram chung)
    this.manh = []; // các mảnh đã in (để đếm lại độc lập)
  }

  /**
   * Thay từ đồng nghĩa theo ngân sách: mỗi chỗ khớp `mau` giữ nguyên chữ gốc nếu cụm đó còn
   * dưới trần, hết trần thì lấy chữ kế tiếp trong `dung` còn chỗ. Tất định (chỉ phụ thuộc
   * các đoạn đã in trước + thứ tự trong đoạn), KHÔNG đổi nghĩa — chỉ đổi chữ.
   */
  xoay(text) {
    if (!this.thayThe.length) return text;
    const cuc = new Map();
    const dem = (k) => (this.dem.get('c|' + k) || 0) + (cuc.get(k) || 0);
    // mọi cụm đắt nằm TRONG một cách nói (kể cả chính nó) — cách nói chỉ được dùng khi tất cả còn chỗ
    const khoaCua = (f) => {
      const w = f.split(' ');
      const ks = [];
      for (let i = 0; i < w.length; i++)
        for (let j = i + 1; j <= w.length; j++) {
          const k = w.slice(i, j).join(' ');
          if (this.cum[k] != null) ks.push(k);
        }
      return ks;
    };
    let out = text;
    for (const r of this.thayThe) {
      out = out.replace(r.re, (m) => {
        const goc = chuanHoa(m, this.cfg);
        const thuTu = r.dung.includes(goc) ? [goc, ...r.dung.filter((d) => d !== goc)] : [goc, ...r.dung];
        for (const f of thuTu) {
          const ks = khoaCua(f);
          if (ks.every((k) => dem(k) < this.cum[k])) {
            for (const k of ks) cuc.set(k, (cuc.get(k) || 0) + 1);
            return /^\p{Lu}/u.test(m) ? f.charAt(0).toLocaleUpperCase(this.cfg.chuThuong) + f.slice(1) : f;
          }
        }
        for (const k of khoaCua(goc)) cuc.set(k, (cuc.get(k) || 0) + 1);
        return m;
      });
    }
    return out;
  }

  /** Các lượt vượt trần mà `text` SẼ gây ra nếu in thêm ngay bây giờ. */
  vuot(text) {
    return this.chiTiet(text).reduce((s, x) => s + x.them, 0);
  }

  chiTiet(text) {
    const kq = [];
    const rieng = ngramCua(text, this.boLoc, 1, this.cumMax, false, this.cfg, this.tcn);
    for (const [k, c] of rieng) {
      const tran = this.cum[k];
      if (tran == null) continue;
      const truoc = this.dem.get('c|' + k) || 0;
      const them = Math.max(0, truoc + c - Math.max(tran, truoc));
      if (them) kq.push({ cum: k, tran, truoc, them, loai: 'cum' });
    }
    const chung = ngramCua(text, this.boLoc, 2, 5, true, this.cfg, this.tcn, this.donVi);
    for (const [k, c] of chung) {
      if (this.cum[k] != null || this.con.has(k)) continue; // đã tính theo trần riêng
      const n = k.split(' ').length / this.donVi;
      const tran = this.chung[n];
      const truoc = this.dem.get('g|' + k) || 0;
      const them = Math.max(0, truoc + c - Math.max(tran, truoc));
      if (them) kq.push({ cum: k, tran, truoc, them, loai: 'chung' });
    }
    return kq;
  }

  /** Ghi nhận một mảnh văn đã in. */
  them(text) {
    this.manh.push(text);
    for (const [k, c] of ngramCua(text, this.boLoc, 1, this.cumMax, false, this.cfg, this.tcn)) {
      if (this.cum[k] != null) this.dem.set('c|' + k, (this.dem.get('c|' + k) || 0) + c);
    }
    for (const [k, c] of ngramCua(text, this.boLoc, 2, 5, true, this.cfg, this.tcn, this.donVi)) {
      this.dem.set('g|' + k, (this.dem.get('g|' + k) || 0) + c);
    }
    return text;
  }

  /** Đếm LẠI từ đầu trên các mảnh đã in (độc lập với bộ đếm tăng dần). */
  thongKe(top = 12) {
    const t = new NganSach({ chung: this.chung, cum: this.cum, da_hieu_chinh: true }, [], this.locale);
    t.boLoc = this.boLoc;
    for (const m of this.manh) t.them(m);
    const vuotCum = [];
    for (const [k, tran] of Object.entries(this.cum)) {
      const n = t.dem.get('c|' + k) || 0;
      if (n > tran) vuotCum.push({ cum: k, so_lan: n, tran });
    }
    const vuotChung = [];
    const dangDem = [];
    for (const [key, n] of t.dem) {
      if (!key.startsWith('g|')) continue;
      const k = key.slice(2);
      if (this.cum[k] != null || this.con.has(k)) continue;
      const tran = this.chung[k.split(' ').length / this.donVi];
      dangDem.push({ cum: k, so_lan: n, tran });
      if (n > tran) vuotChung.push({ cum: k, so_lan: n, tran });
    }
    // bỏ n-gram vượt trần nếu nó chỉ là khúc con của một n-gram vượt trần dài hơn, cùng số lần
    const gop = (ds) =>
      ds.filter(
        (x) =>
          !ds.some(
            (y) =>
              y !== x &&
              y.so_lan === x.so_lan &&
              y.cum.length > x.cum.length &&
              (' ' + y.cum + ' ').includes(' ' + x.cum + ' '),
          ),
      );
    vuotChung.splice(0, vuotChung.length, ...gop(vuotChung));
    dangDem.sort((a, b) => b.so_lan - a.so_lan || a.cum.localeCompare(b.cum, 'vi'));
    const cumDem = Object.keys(this.cum)
      .map((k) => ({ cum: k, so_lan: t.dem.get('c|' + k) || 0, tran: this.cum[k] }))
      .sort((a, b) => b.so_lan / b.tran - a.so_lan / a.tran);
    return {
      vuot_cum: vuotCum,
      vuot_chung: vuotChung,
      so_vuot: vuotCum.length + vuotChung.length,
      cum_dat: cumDem.slice(0, top),
      chung_top: dangDem.slice(0, top),
    };
  }
}

/** Dòng in ra stderr sau mỗi lần ghép. */
export function inThongKe(tk) {
  const f = (x) => `${x.cum}×${x.so_lan}/${x.tran}`;
  const dong = [];
  dong.push(
    `ngân sách cụm: vượt=${tk.so_vuot} (cụm đắt ${tk.vuot_cum.length} · chung ${tk.vuot_chung.length})`,
  );
  dong.push(`  cụm đắt (đã dùng/trần): ${tk.cum_dat.slice(0, 14).map(f).join(' · ')}`);
  dong.push(`  n-gram lặp nhiều nhất (đã dùng/trần): ${tk.chung_top.slice(0, 12).map(f).join(' · ')}`);
  if (tk.so_vuot) dong.push(`  VƯỢT: ${[...tk.vuot_cum, ...tk.vuot_chung].map(f).join(' · ')}`);
  return dong.join('\n');
}
