// Estimated birth hour of a person with no recorded time (Henry's option A, 2026-12-06): the engine scores the 12 hours
// against the documented events (tầng 0) with composer/xac-dinh-gio.mjs and takes the best. Pure ESM, 0 tokens.
//
// Tầng 0 has no biography stages (giai_doan) and no traits (net), so the "enough data" test of xacDinhGio is not used:
// only the table of turning-point years scores. Events that count: weight >= 2 and a stated direction (good/bad).
// Ranking is the one of xacDinhGio: highest overall rate, then turning-point rate, then cycle rate. Hours still tied
// after that are NOT broken by "earliest hour" (xacDinhGio's own last rule), which would give Tý to everyone with no
// scorable event: the tie is broken by a fixed hash of the qid (FNV-1a mod the number of tied hours), so the choice
// is deterministic and spread evenly over the tied hours. Same rule for every tie, with or without events.
//
// Measured (scripts/kho/do-gio.mjs, hour hidden, people with a known AA time): see README, "Whole celeb_births table".
import { xacDinhGio } from '../composer/vendor/composer/xac-dinh-gio.mjs';

/** The biography object xacDinhGio reads, made of tầng 0 events only. */
export function bocTang0(events, net = {}) {
  return {
    slug: 'tang0',
    su_kien: (events || []).filter(
      (e) => (e.huong === 'tot' || e.huong === 'xau') && e.muc >= 2 && e.nam >= 1800 && e.nam <= 2100,
    ),
    giai_doan: [],
    // Wikidata net (lib/kho-wd.mjs): only fields a claim backs; xacDinhGio skips the others.
    net,
  };
}

/** FNV-1a, 32 bit. */
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The hours tied at the top (same overall, turning-point and cycle rate), earliest first. */
export function gioHoa(gio) {
  const key = (g) => [g.tong, g.tyLe.namMoc ?? -1, g.tyLe.daiVan ?? -1];
  const cmp = (a, b) => {
    const A = key(a);
    const B = key(b);
    for (let j = 0; j < A.length; j++) if (A[j] !== B[j]) return B[j] - A[j];
    return 0;
  };
  const best = [...gio].sort(cmp)[0];
  return gio.filter((g) => cmp(g, best) === 0).sort((a, b) => a.i - b.i);
}

/** The hour of the best score; hours tied at the top go by qid hash. */
export function chonHoa(gio, qid) {
  const tied = gioHoa(gio);
  return tied[fnv1a(qid) % tied.length].i;
}

/** { chon: 0..11, gio: 12 scored hours } for one person. `engine` = createEngine() of lib/engine-core.mjs. */
export function gioUoc(engine, { qid, ngay, gioiTinh, events, net }) {
  const kq = xacDinhGio(engine, { ngay, gioiTinh, boc: bocTang0(events, net) });
  return { gio: kq.gio, chon: chonHoa(kq.gio, qid) };
}
