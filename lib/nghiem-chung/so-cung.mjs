// lib/nghiem-chung/so-cung.mjs — dò SỐ ENGINE GHI CỨNG trong văn hồ sơ Nghiệm Chứng (thuần JS: chạy được ở
// Node 20 của CI lẫn trong TS — lib/nghiem-chung/sinh/kiem.ts, scripts/check-nc-so.mjs).
//
// Luật: văn biên tập trỏ số engine bằng mã ({DV4.diem}, {C.Mệnh.diem}, {DV3.diem@Dần} — lib/nghiem-chung/so-engine.ts),
// không chép số. Bộ dò KHÔNG gọi engine (CI không đủ thời gian lập 20k lá số) nên nó dò theo KHUÔN: một số 0–10
// (tối đa 1 chữ số thập phân) đứng ở chỗ văn đang nói về điểm lá số. Cố ý hẹp (luật CLAUDE.md "bộ dò kêu oan là
// bộ dò bị tắt"):
//   · chỉ quét trường BÀN VỀ LÁ SỐ (`TRUONG`); `doiThat` là đời thật (điểm thi, chỉ số…) nên chỉ bắt khi số đứng
//     ngay sau "điểm/mức" hoặc trước "/10";
//   · số nguyên chỉ bắt khi có "điểm/mức" ngay trước hoặc "/10" ngay sau ("đại vận 3", "2 lần" không phải điểm);
//   · bỏ ngày tháng (2/10/2018), số kèm đơn vị (2.5 triệu, 1.5 m), thang điểm khác (4,8 trên 6; 16,8/20).

export const CUNG = [
  'Mệnh',
  'Phụ Mẫu',
  'Phúc Đức',
  'Điền Trạch',
  'Quan Lộc',
  'Nô Bộc',
  'Thiên Di',
  'Tật Ách',
  'Tài Bạch',
  'Tử Tức',
  'Phu Thê',
  'Huynh Đệ',
];
export const CHI = [
  'Tý',
  'Sửu',
  'Dần',
  'Mão',
  'Thìn',
  'Tỵ',
  'Ngọ',
  'Mùi',
  'Thân',
  'Dậu',
  'Tuất',
  'Hợi',
];

const TOK = /(?<![\d.,/:–-])(\d{1,2})(?:[.,](\d))?(?!\d|[.,]\d)/gu;
const DON_VI =
  /^\s*(?:%|triệu|tỷ|nghìn|ngàn|m\b|mét|km|kg|cm|USD|đô|giây|phút|giờ|tuổi|năm|lần|bàn|tháng|ngày|người|lít|độ)/iu;
const THANG_KHAC = /^\s*(?:trên|\/)\s*(?!10\b)\d+(?![.,]\d)\b/u;
const NGAY = /^\s*\/\s*\d{1,2}\s*\//u;
const TRUOC_DIEM = /(?:điểm|mức)(?:\s+[^\s\d]+){0,2}\s+$/iu;
const SAU_10 = /^\s*\/\s*10\b(?!\s*\/)/u;
const DAI_VAN_TRUOC = /đại vận\s*$/iu;

/**
 * Các số trông như điểm engine trong `text`. `chiDiem`: chỉ bắt khi có "điểm/mức" trước hoặc "/10" sau (trường đời thật).
 * @param {string} text
 * @param {{ chiDiem?: boolean }} [o]
 * @returns {{ so: string, i: number }[]}
 */
export function timSoCung(text, o = {}) {
  const out = [];
  if (typeof text !== 'string') return out;
  for (const m of text.matchAll(TOK)) {
    const v = Number(`${m[1]}.${m[2] ?? '0'}`);
    if (v > 10) continue;
    const pre = text.slice(Math.max(0, m.index - 60), m.index);
    const post = text.slice(m.index + m[0].length, m.index + m[0].length + 14);
    if (DON_VI.test(post) || THANG_KHAC.test(post) || NGAY.test(post) || /ngày\s*$/iu.test(pre))
      continue;
    const diem = (TRUOC_DIEM.test(pre) && !DAI_VAN_TRUOC.test(pre)) || SAU_10.test(post);
    if ((o.chiDiem || m[2] == null) && !diem) continue;
    out.push({ so: m[0], i: m.index });
  }
  return out;
}

/** Mã số engine trong văn — đúng khuôn của so-engine.ts `MA_SO`. */
export const MA_SO = /\{(DV\d{1,2}|C\.[^{}@.]+)\.diem(?:@([^{}]+))?\}/gu;

/**
 * Lỗi cú pháp của mã: số đại vận ngoài 1–12, tên cung/canh giờ sai, và mọi `{…}` trông như mã mà không khớp khuôn
 * (vd `{DV4.diem` thiếu ngoặc, `{DV4}`) — vì trang in nguyên chữ những gì không khớp.
 * @param {string} text
 * @returns {string[]}
 */
export function loiMa(text) {
  const loi = [];
  if (typeof text !== 'string') return loi;
  for (const m of text.matchAll(MA_SO)) {
    if (m[1].startsWith('DV')) {
      const n = Number(m[1].slice(2));
      if (n < 1 || n > 12) loi.push(`mã ${m[0]}: đại vận ngoài 1–12`);
    } else if (!CUNG.includes(m[1].slice(2)))
      loi.push(`mã ${m[0]}: "${m[1].slice(2)}" không phải tên cung`);
    if (m[2] != null && !CHI.includes(m[2])) loi.push(`mã ${m[0]}: "${m[2]}" không phải canh giờ`);
  }
  const conLai = text.replace(MA_SO, '');
  for (const m of conLai.matchAll(/\{[^{}]{0,40}\}?|\b(?:DV\d{1,2}|C\.[^\s{}.]+)\.diem\b/gu))
    if (/DV\d|C\.|diem/u.test(m[0])) loi.push(`mã hỏng: "${m[0]}"`);
  return loi;
}

/**
 * Các trường văn xuôi BÀN VỀ LÁ SỐ của một hồ sơ: [khoá, chuỗi, chiDiem].
 * @param {any} h
 * @returns {[string, string, boolean][]}
 */
export function truongVan(h) {
  const r = [];
  const put = (k, v, chiDiem = false) => typeof v === 'string' && r.push([k, v, chiDiem]);
  put('traLoiNgan', h.traLoiNgan);
  (h.banMenh || []).forEach(
    (x, i) => (put(`banMenh.${i}.laSoNoi`, x.laSoNoi), put(`banMenh.${i}.doiThat`, x.doiThat, true))
  );
  (h.daiVan || []).forEach(
    (x, i) => (put(`daiVan.${i}.vi`, x.vi), put(`daiVan.${i}.doiThat`, x.doiThat, true))
  );
  (h.namMoc || []).forEach((x, i) => put(`namMoc.${i}.laSoNoi`, x.laSoNoi));
  if (h.gioRanhGioi)
    (put('gioRanhGioi.lyDo', h.gioRanhGioi.lyDo),
      put('gioRanhGioi.ketLuan', h.gioRanhGioi.ketLuan));
  if (h.gioDoan) {
    put('gioDoan.giaiThich', h.gioDoan.giaiThich);
    (h.gioDoan.bang || []).forEach((b, i) => put(`gioDoan.bang.${i}.lyDo`, b.lyDo));
  }
  (h.ketLuanBienTap || []).forEach((v, i) => put(`ketLuanBienTap.${i}`, v));
  (h.faq || []).forEach((q, i) => (put(`faq.${i}.q`, q.q), put(`faq.${i}.a`, q.a)));
  return r;
}
