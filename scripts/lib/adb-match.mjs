/**
 * Ghép Astro-Databank (ADB) ↔ Wikidata — dùng chung cho `import-celeb-births.mjs`.
 *
 * Quy tắc cứng: LUÔN ghép KÈM ngày sinh trùng khít (`YYYY-MM-DD`). Tên không thôi thì trùng nhau đầy,
 * mà một giờ sinh gắn nhầm người là một lá số SAI hiện ra như thật.
 *
 * ADB cho ba biến thể tên mỗi hồ sơ (cột CSV do `fetch-adb.mjs` sinh):
 *   `ten`     "Họ, Tên"            (tiêu đề trang, có thể kèm chú thích)
 *   `ten_fl`  "Tên Họ"             (`sflname`)
 *   `wiki_en` tiêu đề enwiki       (`swikiname`, dấu _ đã đổi thành khoảng trắng)
 * Wikidata cho: tiêu đề viwiki, tiêu đề enwiki, nhãn tiếng Anh. Hai bên đều có NHIỀU biến thể ⇒ ghép khi
 * BẤT KỲ cặp nào trùng khoá, thay vì chỉ so đúng một tên (bản cũ chỉ so `viTitle || enTitle`, nên người
 * nước ngoài có bài viwiki phiên âm khác ADB là rớt).
 */
import { readFileSync } from 'fs';

/** Ký tự Latin không tách được bằng NFD (cùng họ với `đ` — xem `lib/vn-text.ts`). */
const FOLD = { đ: 'd', ø: 'o', ł: 'l', ß: 'ss', æ: 'ae', œ: 'oe', ð: 'd', þ: 'th', ı: 'i', ħ: 'h' };

/** Chuẩn hoá một tên: bỏ phần chú thích "(…)", bỏ dấu, chữ thường, chỉ còn a-z0-9 và khoảng trắng đơn. */
export function normName(s) {
  return (s || '')
    .replace(/\([^)]*\)/g, ' ') // "John Smith (actor)" → "John Smith"
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[đøłßæœðþıħ]/g, (c) => FOLD[c])
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Khoá thứ tự-bất-kỳ: "Blasetti, Alessandro" và "Alessandro Blasetti" ra CÙNG khoá. */
export function nameKey(s) {
  return normName(s).split(' ').filter(Boolean).sort().join(' ');
}

const tokens = (s) => new Set(normName(s).split(' ').filter(Boolean));

/**
 * `stmerid` ADB → offset phút so với UTC (dương = đông), hoặc `null` nếu không nhận ra định dạng.
 *   `h8w` · `h5:30e` = múi giờ chuẩn (đã gồm giờ mùa hè, ADB tự tính qua `stimetype`)
 *   `m<độ>[e|w]<phút>[<giây>]` = KINH TUYẾN địa phương (LMT/giờ Paris…): `m2e2015` = 2°20'15"E → 9 phút,
 *   `m4e53` → 20 phút. Offset = kinh độ × 4 phút, làm tròn (toVnHour cần số nguyên).
 * 🔴 CHỈ đưa vào đây giá trị `stmerid` ĐẦU TIÊN của trang (khối ngày sinh). Trang còn lặp `stmerid` ở các khối
 * sự kiện sau (nơi ở, di chuyển — `h2e`…); lấy "h… đầu tiên bất kỳ" là gắn nhầm múi giờ nơi khác cho người sinh
 * theo kinh tuyến (Oort `m4e53` ra 120 thay vì 20).
 */
export function zoneToOffsetMin(raw) {
  const h = /^h(\d{1,2})(?::(\d{2}))?\s*([ew])/i.exec(raw || '');
  if (h) return (Number(h[1]) * 60 + Number(h[2] || 0)) * (h[3].toLowerCase() === 'w' ? -1 : 1);
  const m = /^m(\d{1,3})([ew])(\d{2})(\d{2})?$/i.exec(raw || '');
  if (m) {
    const gio = (Number(m[1]) * 3600 + Number(m[3]) * 60 + Number(m[4] || 0)) / 3600;
    return Math.round(gio * 4 * (m[2].toLowerCase() === 'w' ? -1 : 1)) + 0; // +0: tránh -0
  }
  return null;
}

/** CSV một dòng, có nháy. `""` trong ô nháy là một dấu `"`. */
export function csvFields(line) {
  const out = [];
  let cur = '',
    q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((f) => f.trim());
}

/**
 * Đọc CSV của `fetch-adb.mjs`. Trả MỌI hồ sơ có đủ ngày + giờ + múi giờ, kèm rating — việc lọc rating là
 * của caller. Bản CSV cũ (6 cột, không có wiki_en/ten_fl) vẫn đọc được, chỉ thiếu hai biến thể tên.
 */
export function parseAdbCsv(text) {
  const recs = [];
  for (const line of text.trim().split('\n').slice(1)) {
    const [ten, iso, hhmm, rodden, off, gioiTinh, wikiEn, flName, adbId, zone] = csvFields(line);
    if (!iso || !hhmm || off === '' || off === undefined || !Number.isFinite(Number(off))) continue;
    recs.push({
      ten,
      iso,
      hhmm,
      rodden: (rodden || '').toUpperCase(),
      off: Number(off),
      gioiTinh: gioiTinh || '',
      wikiEn: wikiEn || '',
      flName: flName || '',
      adbId: adbId || '',
      zone: zone || '', // `stmerid` thô ('h8w' · 'm2e2015'…) — chỉ để chẩn đoán
    });
  }
  return recs;
}

export const loadAdbFiles = (paths) =>
  parseAdbCsv(
    paths
      .map((p) => readFileSync(p, 'utf-8'))
      .join('\n')
      .replace(/\nten,ngay_sinh[^\n]*/g, '')
  );

/** Chỉ mục theo ngày. `keys` = tập khoá tên của hồ sơ, tính MỘT lần. */
export function buildAdbIndex(recs) {
  const byDate = new Map();
  for (const r of recs) {
    r.keys = new Set([r.ten, r.flName, r.wikiEn].map(nameKey).filter(Boolean));
    r.tok = [r.ten, r.flName, r.wikiEn].map(tokens).filter((t) => t.size);
    const l = byDate.get(r.iso);
    if (l) l.push(r);
    else byDate.set(r.iso, [r]);
  }
  return { byDate, recs };
}

/** Biến thể tên phía Wikidata → `{ keys, tok }`. `names` = [viTitle, enTitle, enLabel] (có thể rỗng). */
export function candidateNames(names) {
  const ns = names.filter(Boolean);
  return {
    keys: new Set(ns.map(nameKey).filter(Boolean)),
    tok: ns.map(tokens).filter((t) => t.size),
  };
}

/** a ⊆ b hoặc b ⊆ a, và chung ≥ 2 từ. */
function subset2(a, b) {
  let chung = 0;
  for (const x of a) if (b.has(x)) chung++;
  return chung >= 2 && (chung === a.size || chung === b.size);
}

/**
 * Ghép một người Wikidata (`iso` + `names`) với chỉ mục ADB.
 *   'key'    — trùng khoá tên (thứ tự từ bất kỳ) ở MỘT cặp biến thể
 *   'subset' — một tên là tập con của tên kia, chung ≥ 2 từ ("Mary Kate Olsen" ↔ "Kate Olsen")
 * Trả `{ rec, how }`, hoặc `{ amb: n }` khi một tầng cho >1 hồ sơ ADB KHÁC NHAU (không đoán), hoặc `null`.
 */
export function matchAdb(index, iso, cand) {
  const list = index.byDate.get(iso);
  if (!list) return null;
  const byKey = list.filter((r) => [...r.keys].some((k) => cand.keys.has(k)));
  if (byKey.length === 1) return { rec: byKey[0], how: 'key' };
  if (byKey.length > 1) return { amb: byKey.length };
  const bySub = list.filter((r) => r.tok.some((a) => cand.tok.some((b) => subset2(a, b))));
  if (bySub.length === 1) return { rec: bySub[0], how: 'subset' };
  if (bySub.length > 1) return { amb: bySub.length };
  return null;
}
