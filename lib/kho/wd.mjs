// Wikidata WITHOUT years (data/kho/wd, scripts/kho/wd-shards.mjs) for the kho pages. Pure ESM, 0 tokens.
//   claims  { P: [ [value, label, sitelinks, ended] ] }   (label = Vietnamese, else English, else '')
//   netTuWd(claims)      -> the `net` object xacDinhGio reads, from POSITIVE claims only
//   viecKhongNam(...)    -> the undated facts of the "Đời thật" block, by palace (strict set only)
//   ngheTieuBieu(...)    -> the occupation to show
//
// Rules (Henry, 2026-12-06; PR #57 data/do-wikidata-khong-nam):
//   · only what a claim states: a missing claim is NEVER read as "no" (no wife, no children, no illness);
//   · P2031/P2032 are not used; no height, genre or instrument; no "khớp/trượt" printed;
//   · `net` takes 7 of the 9 fields (no danh_tieng, no gia_dinh_goc).

const has = (c, p) => (c[p] ?? []).length > 0;
const n = (c, p) => (c[p] ?? []).length;

/** The `net` of xacDinhGio (docs/reports/xac-dinh-gio/SCHEMA.md) from Wikidata claims; keys only when a claim backs them. */
export function netTuWd(c) {
  const net = {};
  // su_nghiep 0..3: how many KINDS of career claim (team, employer, office, label, membership, work, award, nomination).
  const nghe = ['P54', 'P108', 'P39', 'P264', 'P463', 'P800', 'P166', 'P1411'].filter((p) =>
    has(c, p),
  ).length;
  if (nghe) net.su_nghiep = nghe >= 4 ? 3 : nghe >= 2 ? 2 : 1;
  if (has(c, 'P2218')) net.tai_chinh = 2;
  // xuat_ngoai 0..3: signals of life abroad.
  const nat = (c.P27 ?? []).map((x) => x[0]);
  const born = new Set((c.P19 ?? []).map((x) => x[0]));
  const lived = (c.P551 ?? []).map((x) => x[0]);
  const sig =
    (nat.length >= 2 ? 1 : 0) +
    (lived.length && born.size && lived.some((q) => !born.has(q)) ? 1 : 0) +
    ((c.P1532 ?? []).some((x) => nat.length && !nat.includes(x[0])) ? 1 : 0) +
    (has(c, 'P1399') || has(c, 'P2632') ? 1 : 0);
  if (sig) net.xuat_ngoai = Math.min(3, sig);
  if (has(c, 'P69')) net.hoc_van = Math.min(3, n(c, 'P69'));
  const marr = [...(c.P26 ?? []), ...(c.P451 ?? [])];
  if (marr.length) net.hon_nhan = marr.length >= 2 || marr.some((x) => x[3]) ? 'truc_trac' : 'em';
  if (has(c, 'P1050')) net.suc_khoe = 'kem';
  if (has(c, 'P40') || (c.P1971 ?? []).some((x) => Number(x[0]) > 0)) net.con_cai = 'tot';
  return net;
}

// The bare "nhà hoạt động" (activist) of the kho is one Wikidata pick of a long list (Joaquin Phoenix, Marlon Brando...). Specific
// ones ("nhà hoạt động nhân quyền") are the person's own and stay.
const GENERIC = /^(nhà hoạt động|người hoạt động|activist)$/i;

/**
 * The occupation to show. Kept as it is unless it is generic; then the Wikidata occupation (P106, Vietnamese label)
 * with the most sitelinks (the best known), skipping generic ones; when none, kept as it is.
 */
export function ngheTieuBieu(current, c) {
  const cur = (current || '').trim();
  if (cur && !GENERIC.test(cur)) return cur;
  const cand = (c.P106 ?? [])
    .filter((x) => x[1] && /[àáảãạăâđêôơưỳýỷỹỵ]/i.test(x[1]) && !GENERIC.test(x[1]))
    .sort((a, b) => b[2] - a[2]);
  return cand.length ? cand[0][1] : cur;
}

const SHOW = 3;
const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Undated facts by palace: { [cung]: [ { key, names?, extra?, n? } ] }. A name that a dated event already says
 * (`texts` = the events' lines) is not repeated. Strict set only.
 */
export function viecKhongNam(c, texts) {
  const all = texts.map(norm).join('\n');
  const out = {};
  const put = (cung, f) => (out[cung] ??= []).push(f);
  const names = (p, opt = {}) => {
    const list = [];
    for (const x of c[p] ?? []) {
      const l = (x[1] || '').trim();
      if (!l || list.includes(l)) continue;
      if (opt.dedupe !== false && l.length >= 6 && all.includes(norm(l))) continue;
      list.push(l);
    }
    return list;
  };
  const many = (cung, key, p, opt) => {
    const l = names(p, opt);
    if (l.length) put(cung, { key, names: l.slice(0, SHOW), extra: Math.max(0, l.length - SHOW) });
  };
  many('Phu Thê', 'phoiNgau', 'P26');
  many('Phu Thê', 'banDoi', 'P451');
  many('Tử Tức', 'con', 'P40');
  const k = (c.P1971 ?? []).map((x) => Number(x[0])).find((v) => Number.isFinite(v) && v > 0);
  if (k) put('Tử Tức', { key: 'soCon', n: k });
  many('Phụ Mẫu', 'cha', 'P22');
  many('Phụ Mẫu', 'me', 'P25');
  many('Phụ Mẫu', 'truong', 'P69');
  many('Huynh Đệ', 'anhChiEm', 'P3373');
  many('Huynh Đệ', 'hoHang', 'P1038');
  many('Quan Lộc', 'doi', 'P54');
  many('Quan Lộc', 'noiLam', 'P108');
  many('Quan Lộc', 'chucVu', 'P39');
  many('Quan Lộc', 'hang', 'P264');
  many('Quan Lộc', 'tacPham', 'P800');
  many('Quan Lộc', 'giai', 'P166');
  many('Quan Lộc', 'deCu', 'P1411');
  many('Nô Bộc', 'toChuc', 'P463');
  many('Phúc Đức', 'tonGiao', 'P140');
  if ((c.P27 ?? []).length >= 2) put('Thiên Di', { key: 'nhieuQuocTich' });
  const born = new Set((c.P19 ?? []).map((x) => x[0]));
  const away = (c.P551 ?? []).filter((x) => x[1] && born.size && !born.has(x[0])).map((x) => x[1]);
  if (away.length) put('Thiên Di', { key: 'noiO', names: [...new Set(away)].slice(0, SHOW), extra: 0 });
  many('Tật Ách', 'benh', 'P1050');
  many('Tật Ách', 'nguyenNhan', 'P509');
  return out;
}
