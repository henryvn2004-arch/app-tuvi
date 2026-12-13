// "Đối chiếu": real-life events of a famous person set next to each decade of the chart (pure code, 0 LLM tokens).
//
// Inputs are the two P4 sources (docs/reports/xac-dinh-gio/p4-hai-tang.md):
//   · tầng 0 — events built from Wikidata/infobox by rules (data/xac-dinh-gio/tang0/library.json.gz);
//   · Haiku  — events read from the Wikipedia article (data/xac-dinh-gio/p4/boc/*.json.gz).
// Only events we trust are kept: a Haiku event confirmed by tầng 0 (same kind, year ±1), a tầng 0 event of its own,
// or a Haiku event of weight ≥ 2. Everything here is a pure function of its inputs; no engine number is written down.

export type Loai =
  | 'dinh_su_nghiep'
  | 'nham_chuc'
  | 'tac_pham'
  | 'khoi_nghiep'
  | 'hoc_van'
  | 'ket_hon'
  | 'ly_hon'
  | 'sinh_con'
  | 'mat_nguoi_than'
  | 'benh'
  | 'tai_nan'
  | 'phap_ly'
  | 'be_boi'
  | 'that_bai'
  | 'di_cu'
  | 'tai_chinh'
  | 'qua_doi'
  | 'anh_chi_em';

/** Event as stored in P4 (both sources share this shape; tầng 0 adds `nguon`). */
export interface RawEvent {
  nam: number;
  loai: string;
  huong: 'tot' | 'xau' | null | string;
  muc: number;
  ghi?: string;
  ghi_en?: string;
  nguon?: string;
}

/** Palace a kind of event is read in (engine palace names, the same as `term()` and the composer use). */
export const CUNG_CUA_LOAI: Record<Loai, string> = {
  ket_hon: 'Phu Thê',
  ly_hon: 'Phu Thê',
  sinh_con: 'Tử Tức',
  benh: 'Tật Ách',
  tai_nan: 'Tật Ách',
  qua_doi: 'Tật Ách',
  tai_chinh: 'Tài Bạch',
  mat_nguoi_than: 'Phụ Mẫu',
  hoc_van: 'Phụ Mẫu',
  di_cu: 'Thiên Di',
  phap_ly: 'Thiên Di',
  be_boi: 'Thiên Di',
  dinh_su_nghiep: 'Quan Lộc',
  nham_chuc: 'Quan Lộc',
  tac_pham: 'Quan Lộc',
  khoi_nghiep: 'Quan Lộc',
  that_bai: 'Quan Lộc',
  // Siblings' births and deaths (Wikidata P3373; scripts/xac-dinh-gio/huynh-de-mau.mjs): so far a few sample people.
  anh_chi_em: 'Huynh Đệ',
};

export const cungCuaLoai = (loai: string): string | null => CUNG_CUA_LOAI[loai as Loai] ?? null;

export interface SuKien {
  nam: number;
  loai: Loai;
  cung: string;
  xau: boolean;
  muc: 1 | 2 | 3;
  /** Vietnamese sentence, or null when the source only had English. */
  vi: string | null;
  en: string;
  /** Which sources agree: both, tầng 0 only, or Haiku only. */
  nguon: 'ca-hai' | 'tang0' | 'haiku';
  /** The full original line when `vi` was shortened (shown as the hover text). */
  goc?: string;
}

const VI_CHARS = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;
// Accents, or a Vietnamese function word (some lines like "Vai Hero Boy trong The Polar Express" carry no accent).
const VI_WORDS = /(^|\s)(vai|trong|sinh con|tham gia|của|với|được|và)(\s|$)/i;
export const looksVi = (s: string) => VI_CHARS.test(s) || VI_WORDS.test(s);
const clampMuc = (m: number): 1 | 2 | 3 => (m >= 3 ? 3 : m <= 1 ? 1 : 2);

/** Kinds whose subject is a person: both lines must name the same one when both name someone. */
const VE_NGUOI = new Set<string>(['ket_hon', 'ly_hon', 'sinh_con', 'mat_nguoi_than']);

/** Capitalised words of a line (names): what tells one child, spouse or award from another. */
const ten = (s: string) => new Set(s.match(/\p{Lu}[\p{L}'’-]{2,}/gu) ?? []);
const chung = (a: string, b: string) => [...ten(a)].filter((w) => ten(b).has(w)).length;

/** Identity of an event's subject: its line without case and punctuation. */
export const khoaDoiTuong = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Same subject? A person-kind event must share a name with the other when both lines name someone. */
function cungDoiTuong(loai: string, a: string, b: string): boolean {
  if (!VE_NGUOI.has(loai)) return true;
  return ten(a).size && ten(b).size ? chung(a, b) > 0 : true;
}

/**
 * Merge the two sources into the events worth showing.
 *   · Tầng 0 statements are never merged with one another: each is a real occurrence (a prize won in
 *     consecutive years is three events). A kept tầng 0 event has weight ≥ 2.
 *   · Haiku repeats itself, so two Haiku events of one kind about one subject within a year are one (same line,
 *     or the same person for marriages, divorces, children and deaths).
 *   · Across sources, a Haiku event and a tầng 0 event of the same kind and subject, within a year, are the same
 *     fact; a tầng 0 event is eaten by at most one Haiku event. The merged event keeps Haiku's line and tầng 0's year.
 *   · A Haiku-only event needs weight ≥ 2. Events after the year of death are dropped; sorted by year.
 */
export function mergeEvents(haiku: RawEvent[], tang0: RawEvent[], namMat?: number | null): SuKien[] {
  const known = (e: RawEvent) => cungCuaLoai(e.loai) !== null && Number.isInteger(e.nam);
  const text = (e: RawEvent) => (e.ghi_en || e.ghi || '').trim();
  const t = tang0.filter(known);

  // Haiku against Haiku: the stronger of two repeats stays.
  const h: RawEvent[] = [];
  for (const e of haiku.filter(known).sort((a, b) => b.muc - a.muc || a.nam - b.nam)) {
    const dup = h.some(
      (x) =>
        x.loai === e.loai &&
        Math.abs(x.nam - e.nam) <= 1 &&
        (khoaDoiTuong(text(x)) === khoaDoiTuong(text(e)) ||
          (VE_NGUOI.has(e.loai) && chung(text(x), text(e)) > 0)),
    );
    if (!dup) h.push(e);
  }

  const eaten = new Set<number>();
  const out: SuKien[] = [];
  for (const e of h) {
    let best = -1;
    let score: [number, number] = [-1, -9];
    t.forEach((x, i) => {
      if (eaten.has(i) || x.loai !== e.loai || Math.abs(x.nam - e.nam) > 1) return;
      if (!cungDoiTuong(e.loai, text(e), text(x))) return;
      const sc: [number, number] = [chung(text(e), text(x)), -Math.abs(x.nam - e.nam)];
      if (sc[0] > score[0] || (sc[0] === score[0] && sc[1] > score[1])) [best, score] = [i, sc];
    });
    const confirmed = best >= 0;
    if (confirmed) eaten.add(best);
    const muc = clampMuc(Math.max(e.muc, confirmed ? t[best].muc : 0));
    if (!confirmed && muc < 2) continue;
    const ev = make(e, muc, confirmed ? 'ca-hai' : 'haiku');
    // A Wikidata statement dates the event better than a line of prose: a merged event takes tầng 0's year.
    if (confirmed) ev.nam = t[best].nam;
    // Order of preference for the Vietnamese line: Haiku's own, then the tầng 0 line of the event it matched.
    if (!ev.vi && confirmed) {
      const alt = make(t[best], muc, 'tang0');
      ev.vi = alt.vi;
      ev.goc = alt.goc;
    }
    out.push(ev);
  }
  t.forEach((x, i) => {
    if (!eaten.has(i) && clampMuc(x.muc) >= 2) out.push(make(x, clampMuc(x.muc), 'tang0'));
  });

  return out
    .filter((e) => namMat == null || e.nam <= namMat)
    .sort((a, b) => a.nam - b.nam || b.muc - a.muc || (a.en < b.en ? -1 : 1));
}

function make(e: RawEvent, muc: 1 | 2 | 3, nguon: SuKien['nguon']): SuKien {
  const en = (e.ghi_en || e.ghi || '').trim();
  // Haiku sometimes wrote `ghi` in English: then there is no Vietnamese line (the caller may find one elsewhere).
  const full = e.ghi && looksVi(e.ghi) ? e.ghi.trim() : null;
  const vi = full && nguon === 'tang0' ? rutGonGiai(full) : full;
  return {
    nam: e.nam,
    loai: e.loai as Loai,
    cung: CUNG_CUA_LOAI[e.loai as Loai],
    xau: e.huong === 'xau',
    muc,
    vi,
    en,
    nguon,
    ...(full && vi !== full ? { goc: full } : {}),
  };
}

/** Major awards by their English name: the Vietnamese name a reader knows them by. */
const GIAI_LON_VI: [RegExp, string][] = [
  [/academy award|\boscar/i, 'Oscar'],
  [/golden globe/i, 'Quả Cầu Vàng'],
  [/\bemmy/i, 'Emmy'],
  [/grammy/i, 'Grammy'],
  [/nobel prize in literature/i, 'Nobel Văn học'],
  [/nobel peace/i, 'Nobel Hòa bình'],
  [/nobel prize in physics/i, 'Nobel Vật lý'],
  [/nobel prize in chemistry/i, 'Nobel Hóa học'],
  [/nobel prize in (physiology|medicine)/i, 'Nobel Y học'],
  [/nobel.*economic|economic.*nobel/i, 'Nobel Kinh tế'],
  [/nobel/i, 'Nobel'],
  [/palme d'or/i, 'Cành Cọ Vàng'],
  [/cannes/i, 'Liên hoan phim Cannes'],
  [/golden lion|venice/i, 'Liên hoan phim Venice'],
  [/golden bear|berlin/i, 'Liên hoan phim Berlin'],
  [/\bbafta|british academy/i, 'BAFTA'],
  [/\bcésar|\bcesar/i, 'César'],
  [/\btony award|\btony\b/i, 'Tony'],
  [/screen actors guild/i, 'Screen Actors Guild'],
  [/pulitzer/i, 'Pulitzer'],
  [/booker/i, 'Booker'],
  [/peabody/i, 'Peabody'],
  [/\bmtv/i, 'MTV'],
  [/brit award/i, 'Brit'],
  [/billboard/i, 'Billboard'],
  [/american music award/i, 'American Music'],
  [/teen choice/i, 'Teen Choice'],
  [/people's choice/i, 'People’s Choice'],
  [/razzie|golden raspberry/i, 'Mận Vàng (Razzie)'],
  [/saturn/i, 'Sao Thổ'],
  [/independent spirit/i, 'Independent Spirit'],
  [/directors guild/i, 'Hiệp hội Đạo diễn Mỹ'],
  [/ballon d'or/i, 'Quả bóng vàng'],
  [/presidential medal of freedom/i, 'Huân chương Tự do của Tổng thống'],
  [/legion of honou?r/i, 'Bắc đẩu bội tinh'],
  [/fields medal/i, 'Huy chương Fields'],
  [/turing award/i, 'Turing'],
  [/kennedy center honors/i, 'Kennedy Center Honors'],
];
const GIAI_DIEN_ANH = /film|movie|actor|actress|cinema|screen|director|screenplay|festival/i;
const GIAI_THE_THAO =
  /football|soccer|footballer|player|athlete|sport|fifa|uefa|world cup|olympic|league|cup|golden (boot|ball|boy)|team of the year/i;
const GIAI_AM_NHAC = /music|song|album|singer|band|record|concert/i;

/**
 * Shorten an award sentence of tầng 0 ("Nhận …", "Được đề cử …"): one award per line, no cut-off tail, a Wikidata
 * Vietnamese name kept as it is; an English-only name becomes the major award it is, or a plain "giải thưởng …".
 */
export function rutGonGiai(line: string): string {
  const m = /^(Nhận|Được đề cử)\s+(.+)$/.exec(line);
  if (!m) return line;
  const first = m[2]
    .split(/\s+&\s+/)[0]
    .replace(/…$/, '')
    .trim();
  if (looksVi(first)) return `${m[1]} ${first}`;
  const known = GIAI_LON_VI.find(([re]) => re.test(first));
  if (known) return `${m[1]} giải ${known[1]}`;
  const kind = GIAI_DIEN_ANH.test(first) ? ' điện ảnh' : GIAI_AM_NHAC.test(first) ? ' âm nhạc' : '';
  return `${m[1]} giải thưởng${kind}`;
}

/** Importance for picking which events of a decade show first: weight, then setbacks, then both sources agreeing. */
export const uuTien = (e: SuKien) =>
  e.muc * 100 + (e.xau ? 20 : 0) + (e.nguon === 'ca-hai' ? 10 : 0) + (e.loai === 'khoi_nghiep' ? -1 : 0);
const laGiai = (e: SuKien) => e.loai === 'dinh_su_nghiep';

/**
 * Events a palace is about, besides the kinds `CUNG_CUA_LOAI` already files under it. Only kinds P4 really has;
 * a palace whose themes have no kind in P4 (siblings, friends and colleagues, religion) gets none and falls back to
 * the general order.
 *   Phúc Đức: the family circle's losses (a relative's death).
 *   Điền Trạch: home and property: moving house or country, money matters.
 *   Huynh Đệ: has its own kind now (`anh_chi_em`, siblings' births and deaths), so nothing to add.
 *   Nô Bộc: P4 has no kind for friends or colleagues.
 * Mệnh has no kind of its own: its theme is the person's turning points, events of weight 3 (see `deChu`).
 */
const CUNG_LIEN_QUAN: Record<string, Loai[]> = {
  'Phúc Đức': ['mat_nguoi_than'],
  'Điền Trạch': ['di_cu', 'tai_chinh'],
  'Huynh Đệ': [],
  'Nô Bộc': [],
};

/**
 * The theme of a reading chapter that gets a "real life" block of its own: a palace chapter, whatever its palace (Mệnh
 * takes the turning points, events of weight 3); the overview (chapter 1) and every other chapter get none.
 */
export const chuDeChuong = (cung?: string): string | null => cung ?? null;

/** Does the event belong to the theme of the decade's palace? */
export function deChu(cung: string, e: SuKien): boolean {
  if (cung === 'Mệnh') return e.muc === 3;
  return e.cung === cung || (CUNG_LIEN_QUAN[cung] ?? []).includes(e.loai);
}

/** The direction the engine gives a decade or a palace: favourable, unfavourable, middling, or none. */
export type Chieu = 'tot' | 'xau' | 'vua' | null;

/**
 * Which events of one decade (or palace) show at once (`nHien`) and which wait behind "more" (at most `max` in all).
 * Order of reasons, the first to differ wins:
 *   1. along the engine's direction: a Thuận decade puts favourable events first, a Kém one setbacks; a Trung bình
 *      one takes the best favourable and the best setback, then goes on by the rest;
 *   2. on the palace's theme (`deChu`);
 *   3. weight (muc), then both sources agreeing;
 *   4. variety: a kind not yet shown, and at most one award at once.
 * Too few events along the direction are made up from the others in the same order.
 */
export function phanHienSan(
  events: SuKien[],
  cung: string,
  chieu: Chieu = null,
  nHien = 3,
  max = 6,
): { hien: SuKien[]; them: SuKien[] } {
  const theo = (e: SuKien) => (chieu === 'tot' ? !e.xau : chieu === 'xau' ? e.xau : false);
  const diem = (e: SuKien) =>
    (theo(e) ? 1e6 : 0) + (deChu(cung, e) ? 1e5 : 0) + e.muc * 100 + (e.nguon === 'ca-hai' ? 10 : 0);
  const all = [...events].sort((a, b) => diem(b) - diem(a) || a.nam - b.nam);
  const hien: SuKien[] = [];
  const take = (e: SuKien) => hien.push(e);
  if (chieu === 'vua') {
    // one favourable and one setback first, when there are both
    for (const bad of [false, true]) {
      const e = all.find((x) => x.xau === bad);
      if (e && hien.length < nHien) take(e);
    }
  }
  while (hien.length < nHien) {
    const left = all.filter((e) => !hien.includes(e));
    if (!left.length) break;
    // the best group by reasons 1–3, then reason 4 inside it
    const top = diem(left[0]) - (left[0].nguon === 'ca-hai' ? 10 : 0);
    const same = left.filter((e) => diem(e) - (e.nguon === 'ca-hai' ? 10 : 0) === top);
    const capOk = (e: SuKien) => !(laGiai(e) && hien.some(laGiai));
    // Variety is the last reason: it only chooses inside the group, it never lets a worse group in.
    take(same.find((e) => capOk(e) && !hien.some((x) => x.loai === e.loai)) ?? same.find(capOk) ?? same[0]);
  }
  const them = all.filter((e) => !hien.includes(e)).slice(0, Math.max(0, max - hien.length));
  return { hien, them };
}

/** For a Vietnamese page: only events that have a Vietnamese line, so no English sentence shows up there. */
export const chiTiengViet = (events: SuKien[]): SuKien[] => events.filter((e) => e.vi !== null);

export interface DaiVanKhung {
  thuTu: number;
  namTu: number;
  namDen: number;
}

/** Events of each decade (by the decade's calendar years), best first. Decades with no event are left out. */
export function theoDaiVan<D extends DaiVanKhung>(
  events: SuKien[],
  daiVan: D[],
): { dv: D; events: SuKien[] }[] {
  return daiVan
    .map((dv) => ({
      dv,
      events: events
        .filter((e) => e.nam >= dv.namTu && e.nam <= dv.namDen)
        .sort((a, b) => uuTien(b) - uuTien(a) || a.nam - b.nam),
    }))
    .filter((x) => x.events.length > 0)
    .sort((a, b) => a.dv.thuTu - b.dv.thuTu);
}

/** Wikipedia article URL from the P4 source record `{lang, title}`. */
export function wikiUrl(nguon?: { lang?: string; title?: string } | null): string | null {
  if (!nguon?.lang || !nguon?.title || !/^[a-z-]{2,12}$/.test(nguon.lang)) return null;
  return `https://${nguon.lang}.wikipedia.org/wiki/${encodeURIComponent(nguon.title.replace(/ /g, '_'))}`;
}
