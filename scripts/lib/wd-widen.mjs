/**
 * Nới lượt kéo Wikidata CHỈ cho người ADB có giờ sinh — dùng chung cho `import-celeb-births.mjs --widen`.
 *
 * Lượt kéo chính bắt buộc ảnh (P18) và sitelinks ≥ 5 nên bỏ sót người ADB có link wiki (đo: 21.601/33.670 hồ sơ ADB
 * chưa ghép). Thay vì kéo đại trà mọi người không ảnh, đi NGƯỢC từ ADB: link bài (`swikiname`) → qid → đọc đúng những
 * qid đó. Hai bước, đều rẻ:
 *   1. API của chính wiki bài (`prop=pageprops&redirects=1`, 50 tiêu đề/lượt): tiêu đề → qid. Đi qua redirect + chuẩn
 *      hoá tiêu đề — khỏi tự đoán cách mã hoá URL sitelink trong SPARQL (đoán sai là rụng im lặng).
 *   2. SPARQL `VALUES ?p {…}` theo qid (bên import-celeb-births.mjs), CÙNG các trường như lượt chính, không bắt ảnh/sitelinks.
 */

/** Tiền tố ADB KHÔNG phải bài Wikipedia ("awikien:", "Draft:", "User:"…) — bỏ, đoán wiki nào cũng là đoán. */
const NOT_ARTICLE = /^(a+wiki\w+|Draft|User|Talk|Category|File|Template):/;

/** `wiki_en` của ADB → `{ site, lang, title }` hoặc null. Trơn = enwiki; "wikipedia fr:X" = frwiki. */
export function adbWikiRef(wikiEn) {
  const w = (wikiEn || '').trim();
  if (!w) return null;
  const m = /^wikipedia ([a-z]{2,3}):(.+)$/.exec(w);
  if (m) return { site: `${m[1]}wiki`, lang: m[1], title: m[2].trim() };
  if (NOT_ARTICLE.test(w)) return null;
  return { site: 'enwiki', lang: 'en', title: w };
}

async function getJson(url, ua, sleep) {
  let loi;
  for (let i = 0; i < 5; i++) {
    if (i) await sleep(2000 * 2 ** (i - 1));
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': ua, Accept: 'application/json' } });
    } catch (e) {
      loi = e;
      continue;
    }
    if (res.ok) return res.json();
    loi = new Error(`HTTP ${res.status} ${url.slice(0, 80)}`);
    if (res.status < 500 && res.status !== 429) throw loi;
    const ra = Number(res.headers.get('retry-after'));
    if (ra) await sleep(Math.min(60, ra) * 1000); // 429 từ IP egress dùng chung: nghe theo Retry-After
  }
  throw loi;
}

/**
 * `refs` = [{ lang, title }]. Điền `cache` (`"lang:title" → qid | null`) — CHỈ cho tiêu đề của lô gọi API THÀNH CÔNG.
 * 🔴 Lô lỗi (429/mạng) KHÔNG được ghi là "không có qid": bản đầu làm đúng điều đó ⇒ rụng im lặng cả lô 50 người,
 * và cache nhớ luôn. Lô lỗi được thử lại tối đa 3 vòng (nghỉ 30 giây giữa các vòng); còn lỗi thì trả về số lượng.
 * Tiêu đề có `|` bị bỏ (là dấu ngăn của API). `save()` gọi mỗi 20 lô để cache không mất khi tiến trình chết.
 * Trả `{ failed }` = số tiêu đề vẫn chưa hỏi được.
 */
export async function titlesToQids(refs, { ua, sleep, cache, save, delayMs = 250, onProgress }) {
  const byLang = new Map();
  for (const r of refs) {
    const key = `${r.lang}:${r.title}`;
    if (r.title.includes('|') || key in cache) continue;
    (byLang.get(r.lang) || byLang.set(r.lang, new Set()).get(r.lang)).add(r.title);
  }
  let chunks = [];
  for (const [lang, set] of byLang) {
    const list = [...set];
    for (let i = 0; i < list.length; i += 50) chunks.push({ lang, titles: list.slice(i, i + 50) });
  }
  const total = chunks.reduce((n, c) => n + c.titles.length, 0);
  let done = 0;
  for (let vong = 0; vong < 4 && chunks.length; vong++) {
    if (vong) {
      console.error(`\n  ${chunks.length} lô lỗi — nghỉ 30 giây rồi thử lại (vòng ${vong})`);
      await sleep(30000);
    }
    const loi = [];
    let n = 0;
    for (const c of chunks) {
      const url =
        `https://${c.lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2` +
        `&prop=pageprops&ppprop=wikibase_item&redirects=1&titles=${encodeURIComponent(c.titles.join('|'))}`;
      let j;
      try {
        j = await getJson(url, ua, sleep);
      } catch {
        loi.push(c);
        continue;
      }
      const norm = new Map((j.query?.normalized || []).map((x) => [x.from, x.to]));
      const redir = new Map((j.query?.redirects || []).map((x) => [x.from, x.to]));
      const page = new Map((j.query?.pages || []).map((p) => [p.title, p]));
      for (const t of c.titles) {
        let f = norm.get(t) ?? t;
        f = redir.get(f) ?? f;
        cache[`${c.lang}:${t}`] = page.get(f)?.pageprops?.wikibase_item || null;
      }
      done += c.titles.length;
      onProgress?.(done, total);
      if (++n % 20 === 0) save?.();
      await sleep(delayMs);
    }
    chunks = loi;
  }
  save?.();
  return { failed: chunks.reduce((n, c) => n + c.titles.length, 0) };
}
