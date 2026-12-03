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
// ============================================================

const RONG = Object.freeze({
  // trần chung theo độ dài n-gram — hiệu chỉnh trên 4 lá số v3 (xem bao-cao.md, mục v4)
  chung: { 2: 7, 3: 4, 4: 3, 5: 3 },
});

// Từ chức năng: n-gram mà đầu HOẶC cuối là một từ này không được tính (cụm cụt như "của anh").
const TU_CHUC_NANG = new Set(
  (
    'và của là có không cho một những các được với trong khi thì mà này đó ở đã sẽ cũng còn ' +
    'như để từ tới đến rất hơn nhất lại vẫn chỉ cả mỗi mọi nên hay hoặc nếu vì nhưng thế ' +
    'ra vào lên xuống đi anh chị mình người ai gì nào đâu sao bị bởi theo về trên dưới ' +
    'rồi đang cứ chưa chẳng đừng phải thể làm nó họ ta tôi em ông bà ấy kia đây thôi ngay ' +
    'cùng nữa luôn mới càng quá khá tự do tại sau trước giữa ngoài cái việc chuyện'
  ).split(' ')
);

const CHI_CAT = /[.!?;:,()[\]{}“”"*#|>→←·—–\-\n\r\t/=+<]|\d+/g;

/**
 * Bộ lọc ngắt: `entities` = tên riêng engine điền (sao/cung/chi — phân biệt hoa/thường);
 * `chuDe` = từ chủ đề hiển nhiên lặp lại (cha mẹ, vợ chồng… — không phân biệt hoa/thường).
 * Chỗ khớp được thay bằng dấu ngắt để n-gram không đi qua chúng.
 */
export function dungBoLoc(entities, chuDe = [], tuGhep = []) {
  const re = (ds, flags) => {
    const u = [...new Set(ds)].sort((a, b) => b.length - a.length);
    if (!u.length) return null;
    const esc = u.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`(?<![\\p{L}])(?:${esc.join('|')})(?![\\p{L}])`, flags);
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

const chuanHoa = (s) => tachAmTiet(s, null).flat().join(' ');

export function tachAmTiet(text, boLoc) {
  let t = String(text).normalize('NFC');
  if (boLoc) t = boLoc(t);
  const out = [];
  for (const seg of t.split(CHI_CAT)) {
    const toks = seg.toLocaleLowerCase('vi').match(/[\p{L}‿]+/gu);
    if (toks && toks.length) out.push(toks);
  }
  return out; // mảng các đoạn-không-dấu-câu, mỗi đoạn là mảng âm tiết
}

/** Mọi n-gram (n = nMin..nMax) của text: Map<cụm, số lần>. */
function ngramCua(text, boLoc, nMin, nMax, locChung) {
  const m = new Map();
  for (const toks of tachAmTiet(text, boLoc)) {
    for (let n = nMin; n <= nMax; n++) {
      for (let i = 0; i + n <= toks.length; i++) {
        if (locChung && (TU_CHUC_NANG.has(toks[i]) || TU_CHUC_NANG.has(toks[i + n - 1]))) continue;
        const k = toks.slice(i, i + n).join(' ');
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
   */
  constructor(cauHinh = {}, entities = []) {
    this.chung = { ...RONG.chung, ...(cauHinh.chung || {}) };
    this.cum = {};
    for (const [k, v] of Object.entries(cauHinh.cum || {})) {
      if (k.startsWith('_')) continue;
      this.cum[chuanHoa(k)] = v;
    }
    this.cumMax = Math.max(1, ...Object.keys(this.cum).map((k) => k.split(' ').length));
    // Luật thay từ đồng nghĩa: { mau: <regex nguồn>, dung: ["sách", "cổ thư", …] }
    this.thayThe = (cauHinh.thay_the || [])
      .filter((r) => r && r.mau)
      .map((r) => ({ re: new RegExp(r.mau, 'gu'), dung: r.dung.map(chuanHoa) }));
    this.boLoc = dungBoLoc(entities, cauHinh.chu_de || [], cauHinh.tu_ghep || []);
    // n-gram con của một cụm đắt thì thuộc trần của cụm đó, không tính vào trần chung
    this.con = new Set();
    for (const k of Object.keys(this.cum)) {
      const w = k.split(' ');
      for (let i = 0; i < w.length; i++)
        for (let j = i + 2; j <= w.length; j++)
          if (j - i < w.length) this.con.add(w.slice(i, j).join(' '));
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
        const goc = chuanHoa(m);
        const thuTu = r.dung.includes(goc)
          ? [goc, ...r.dung.filter((d) => d !== goc)]
          : [goc, ...r.dung];
        for (const f of thuTu) {
          const ks = khoaCua(f);
          if (ks.every((k) => dem(k) < this.cum[k])) {
            for (const k of ks) cuc.set(k, (cuc.get(k) || 0) + 1);
            return /^\p{Lu}/u.test(m) ? f.charAt(0).toLocaleUpperCase('vi') + f.slice(1) : f;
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
    const rieng = ngramCua(text, this.boLoc, 1, this.cumMax, false);
    for (const [k, c] of rieng) {
      const tran = this.cum[k];
      if (tran == null) continue;
      const truoc = this.dem.get('c|' + k) || 0;
      const them = Math.max(0, truoc + c - Math.max(tran, truoc));
      if (them) kq.push({ cum: k, tran, truoc, them, loai: 'cum' });
    }
    const chung = ngramCua(text, this.boLoc, 2, 5, true);
    for (const [k, c] of chung) {
      if (this.cum[k] != null || this.con.has(k)) continue; // đã tính theo trần riêng
      const n = k.split(' ').length;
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
    for (const [k, c] of ngramCua(text, this.boLoc, 1, this.cumMax, false)) {
      if (this.cum[k] != null) this.dem.set('c|' + k, (this.dem.get('c|' + k) || 0) + c);
    }
    for (const [k, c] of ngramCua(text, this.boLoc, 2, 5, true)) {
      this.dem.set('g|' + k, (this.dem.get('g|' + k) || 0) + c);
    }
    return text;
  }

  /** Đếm LẠI từ đầu trên các mảnh đã in (độc lập với bộ đếm tăng dần). */
  thongKe(top = 12) {
    const t = new NganSach({ chung: this.chung, cum: this.cum }, []);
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
      const tran = this.chung[k.split(' ').length];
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
              (' ' + y.cum + ' ').includes(' ' + x.cum + ' ')
          )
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
    `ngân sách cụm: vượt=${tk.so_vuot} (cụm đắt ${tk.vuot_cum.length} · chung ${tk.vuot_chung.length})`
  );
  dong.push(`  cụm đắt (đã dùng/trần): ${tk.cum_dat.slice(0, 14).map(f).join(' · ')}`);
  dong.push(
    `  n-gram lặp nhiều nhất (đã dùng/trần): ${tk.chung_top.slice(0, 12).map(f).join(' · ')}`
  );
  if (tk.so_vuot) dong.push(`  VƯỢT: ${[...tk.vuot_cum, ...tk.vuot_chung].map(f).join(' · ')}`);
  return dong.join('\n');
}
