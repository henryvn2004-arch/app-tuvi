// ============================================================
// composer/thuat-ngu.mjs — hook `ten(vi, kind?)`: tên Việt do engine điền (sao, cung, chi, can, cục, hành, độ sáng,
// Tuần/Triệt, tên cách cục) → tên trong locale, theo BẢNG THUẬT NGỮ CHUNG data/thuat-ngu/thuat-ngu.json (một nguồn,
// không có bảng thứ ba). Hàm thuần: nhận nội dung file đã parse (KHÔNG đọc file ở đây — lib/composer.ts đọc).
//
//   const ten = dungTen(thuatNguJson, 'en');
//   ten('Tử Vi', 'sao') → 'Zi Wei'   ten('Thân', 'chi') → 'Shen (Monkey)'   ten('Thân', 'cung') → 'Body Palace'
//
// `kind` tách chữ trùng tên: 'Thân' là chi hoặc cung; 'Lộc' là tứ hoá hoặc biệt danh cung. Không có `kind` thì lấy mục đầu
// tiên khớp; 'cach' trượt nhóm cach_cuc thì lùi về mọi nhóm. Không tìm thấy → trả NGUYÊN chuỗi vào (không đoán). Mục `chi` trong file là bí danh ("Miếu" → "miếu địa").
// ============================================================
const COT = { en: 'en', es: 'es', ja: 'ja', ko: 'ko', 'zh-hant': 'zh_hant' };
const KHAC_SAO = ['chi', 'can', 'cung', 'biet_danh_cung', 'cuc', 'ngu_hanh', 'cach_cuc', 'do_sang'];
const KIND_NHOM = {
  chi: ['chi'],
  can: ['can'],
  cung: ['cung', 'biet_danh_cung'],
  hanh: ['ngu_hanh'],
  cuc: ['cuc'],
  tt: ['tuan_triet'],
  cach: ['cach_cuc'],
  sang: ['do_sang'],
};

/** Hàm tra tên cho một locale; `vi` → hàm đồng nhất (đầu ra tiếng Việt đi thẳng, không đổi byte). */
export function dungTen(thuatNgu, locale) {
  if (locale === 'vi') return (vi) => vi;
  const cot = COT[locale];
  if (!cot) throw new Error(`thuat-ngu: không có cột cho locale "${locale}"`);
  const muc = thuatNgu.muc || [];
  const truc = new Map(); // `${nhom}|${vi}` → mục
  const bd = new Map(); // `${nhom}|${bí danh}` → mục
  const dau = new Map(); // vi → mục đầu tiên (mọi nhóm)
  const dauBd = new Map();
  for (const m of muc) {
    if (!truc.has(`${m.nhom}|${m.vi}`)) truc.set(`${m.nhom}|${m.vi}`, m);
    if (!dau.has(m.vi)) dau.set(m.vi, m);
    for (const a of [].concat(m.chi || [])) {
      if (!bd.has(`${m.nhom}|${a}`)) bd.set(`${m.nhom}|${a}`, m);
      if (!dauBd.has(a)) dauBd.set(a, m);
    }
  }
  const nhomCua = (kind) =>
    kind === 'sao'
      ? [...new Set(muc.map((m) => m.nhom))].filter((n) => !KHAC_SAO.includes(n))
      : KIND_NHOM[kind];
  const tim = (vi, kind) => {
    const ns = kind ? nhomCua(kind) : null;
    if (!ns) return dau.get(vi) || dauBd.get(vi) || null;
    for (const n of ns) if (truc.has(`${n}|${vi}`)) return truc.get(`${n}|${vi}`);
    for (const n of ns) if (bd.has(`${n}|${vi}`)) return bd.get(`${n}|${vi}`);
    // Tên cách cục engine hay đặt theo tên sao/nhóm sao/giai đoạn ("Lộc Tồn", "Hình Riêu", "Đế Vượng") → lùi về mọi nhóm.
    if (kind === 'cach') return dau.get(vi) || dauBd.get(vi) || null;
    return null;
  };
  return (vi, kind) => {
    if (!vi) return vi;
    const m = tim(String(vi), kind);
    return (m && m[cot]) || vi;
  };
}
