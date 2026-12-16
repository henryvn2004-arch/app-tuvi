#!/usr/bin/env node
/**
 * BỘ DÒ: trang người của thư viện (lib/kho/mo-hinh.ts + trang-nguoi.ts) dựng ĐÚNG từ bản ghi giờ an sao, bằng CHẠY THẬT trên 2 hàng thật
 * của DB (tests/fixtures/kho, cắt gọn): một người `adb` (giờ ghi nhận → giờ+ngày VN) và một người `doan` (hạng DD có giờ ADB nhưng KHÔNG
 * dùng giờ ghi nhận). Chạy bằng: node --experimental-strip-types --no-warnings --import ./scripts/ts-alias-hooks.mjs scripts/check-kho-trang.mjs
 *   1. đủ 23 chương, mỗi chương có đoạn văn; Mệnh/cục/Thân của bài = cột `menh/cuc/than` của file giờ an sao;
 *   2. adb: hiện giờ địa phương VÀ giờ VN, /nghiem-chung; doan: KHÔNG hiện birth_time (09:30), /xac-dinh-gio-sinh;
 *   3. tên có ký tự đặc biệt (<script>, ", &) bị escape ở mọi chỗ (HTML, meta, JSON-LD); JSON-LD parse được và không có `</script>` thô;
 *   5. hub/sitemap/bảng slug cũ nhất quán (hub.tsv.gz): phân trang kẹp, tìm không dấu, escape, noindex tìm kiếm, mỗi slug một mục, slug-cu ↔ hub cùng mục.
 *   4. người ít sự kiện + không giờ ghi nhận ⇒ noindex; người adb ⇒ index; canonical đúng mục + slug.
 * Red-team: gỡ `esc()` khỏi tên ở trang-nguoi.ts ⇒ mục 3 đỏ; đổi `mucCua` ⇒ mục 2 đỏ.
 */
import fs from 'node:fs';
import path from 'node:path';

const R = process.cwd();
let fail = 0;
const bad = (m) => {
  console.error('✗ ' + m);
  fail++;
};
const ok = (c, m) => c || bad(m);
const fx = (n) => JSON.parse(fs.readFileSync(path.join(R, 'tests/fixtures/kho', n), 'utf8'));
const { dungMoHinh } = await import(path.join(R, 'lib/kho/mo-hinh.ts'));
const { trangNguoiHtml } = await import(path.join(R, 'lib/kho/trang-nguoi.ts'));
const ld = (html) => {
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  return m ? JSON.parse(m[1]) : null;
};

for (const [ten, f] of [
  ['adb-maiwenn.json', fx('adb-maiwenn.json')],
  ['doan-putin.json', fx('doan-putin.json')],
]) {
  const m = dungMoHinh(f.hang, f.hoSo, 2026);
  const { html } = trangNguoiHtml(m);
  const adb = f.hoSo.nguon === 'adb';
  ok(m.bai.chuong.length === 23, `${ten}: ${m.bai.chuong.length} chương ≠ 23`);
  ok(
    m.bai.chuong.every((c) => c.paragraphs.length > 0),
    `${ten}: có chương rỗng`
  );
  ok(m.bai.meta.menh === f.hoSo.menh, `${ten}: Mệnh bài ${m.bai.meta.menh} ≠ file ${f.hoSo.menh}`);
  ok(m.bai.meta.cuc === f.hoSo.cuc, `${ten}: cục bài ${m.bai.meta.cuc} ≠ file ${f.hoSo.cuc}`);
  ok(m.bai.meta.than === f.hoSo.than, `${ten}: Thân bài ${m.bai.meta.than} ≠ file ${f.hoSo.than}`);
  ok(m.daiVan.length === 9, `${ten}: ${m.daiVan.length} đại vận ≠ 9`);
  ok((html.match(/class="chapter"/g) || []).length === 23, `${ten}: HTML không đủ 23 chương`);
  ok(m.muc === (adb ? 'nghiem-chung' : 'xac-dinh-gio-sinh'), `${ten}: sai mục ${m.muc}`);
  ok(
    html.includes(`<link rel="canonical" href="https://www.tuviminhbao.com/${m.muc}/${m.slug}">`),
    `${ten}: canonical sai`
  );
  if (adb) {
    ok(
      html.includes('01:25') && html.includes('06:25'),
      `${ten}: adb phải hiện giờ địa phương 01:25 VÀ giờ VN 06:25`
    );
    ok(m.indexable && html.includes('content="index, follow'), `${ten}: người adb phải index`);
  } else {
    ok(!html.includes('09:30'), `${ten}: doan KHÔNG được hiện birth_time (09:30)`);
    ok(
      !m.indexable && html.includes('content="noindex, follow"'),
      `${ten}: doan ít sự kiện phải noindex`
    );
  }
  const j = ld(html);
  ok(
    j &&
      j['@graph']?.some((x) => x['@type'] === 'Person') &&
      j['@graph'].some((x) => x['@type'] === 'BreadcrumbList'),
    `${ten}: JSON-LD thiếu Person/BreadcrumbList`
  );
}

// ── bảng 12 giờ (hạng doan) + hộp Hỏi Thầy ──────────────────────────────────────
{
  const { bangGioDoan } = await import(path.join(R, 'lib/kho/bang-gio.ts'));
  const b = fx('doan-borowski.json');
  const m = dungMoHinh(b.hang, b.hoSo, 2026);
  const html = trangNguoiHtml(m).html;
  ok(m.an.nguon === 'doan' && m.bangGio, 'bảng giờ: người doan có sự kiện phải có bảng');
  ok(
    m.bangGio?.dong.length === 12 && m.bangGio.chon === b.hoSo.gio_idx,
    'bảng giờ: phải đủ 12 dòng và giờ chọn = gio_idx của bản ghi'
  );
  ok((html.match(/<tr class="chosen">/g) || []).length === 1, 'bảng giờ: đúng MỘT dòng được chọn');
  ok(
    html.includes('id="gio-sinh"') && html.includes(`<td data-l="Giờ">${m.canh}<`),
    'bảng giờ: thiếu khối/dòng giờ chọn'
  );
  // adb KHÔNG có bảng; doan thiếu dữ liệu hoặc không tái lập được giờ đã chọn ⇒ ẩn bảng (không đoán)
  const adb = fx('adb-maiwenn.json');
  ok(
    !trangNguoiHtml(dungMoHinh(adb.hang, adb.hoSo, 2026)).html.includes('id="gio-sinh"'),
    'bảng giờ: người adb không được có bảng'
  );
  const goc = {
    qid: b.hoSo.qid,
    ngay: b.hoSo.ngay_an_sao,
    gender: 'nam',
    events: [...b.hoSo.t0, ...(b.hoSo.m3 ?? [])],
    wd: b.hoSo.wd ?? {},
  };
  ok(bangGioDoan({ ...goc, gioIdx: b.hoSo.gio_idx }), 'bảng giờ: đối chứng — bản gốc phải ra bảng');
  ok(
    bangGioDoan({ ...goc, gioIdx: (b.hoSo.gio_idx + 1) % 12 }) === null,
    'bảng giờ: giờ đã chọn lệch đỉnh phải ẩn bảng'
  );
  ok(
    bangGioDoan({ ...goc, events: [], wd: {}, gioIdx: b.hoSo.gio_idx }) === null,
    'bảng giờ: không có gì để chấm phải ẩn bảng'
  );
  // Người doan CÓ birth_time ghi sẵn (hạng DD) nhưng bảng vẫn hiện: bảng/html không bao giờ lộ giờ khai sinh (đối chứng: phải CÓ bảng)
  const lo = trangNguoiHtml(
    dungMoHinh({ ...b.hang, birth_time: '09:31:00', rodden: 'DD' }, b.hoSo, 2026)
  ).html;
  ok(lo.includes('id="gio-sinh"'), 'bảng giờ: đối chứng — doan có birth_time vẫn phải ra bảng');
  ok(!lo.includes('09:31'), 'bảng giờ: lộ birth_time của hạng doan');
  // hộp cuối trang (id cũ "hoi-thay"): ĐỢT 2 (2026-12-16) lối chat ẩn ⇒ chỉ còn link "Lập lá số" sang
  // /app/luan-giai-tuvi; không link chat /app, không giá, không "AI". "Chương 1 miễn phí" nay là THẬT
  // (/api/luan-giai-tuvi preview:true) nên không còn cấm chữ "miễn phí".
  const cuoi = html.slice(html.indexOf('id="hoi-thay"'));
  ok(
    cuoi.includes('href="/app/luan-giai-tuvi"') && !cuoi.includes('href="/app"'),
    'hộp cuối trang: phải link /app/luan-giai-tuvi và KHÔNG còn link chat /app'
  );
  ok(
    !/data-tvp-price|\bAI\b|trí tuệ nhân tạo|Luận Đường|Trợ lý|Hỏi Thầy/i.test(cuoi),
    'hộp cuối trang: chữ cấm (giá/AI/tên cũ/Hỏi Thầy)'
  );
  ok(!/\bfetch\(|\/api\//.test(cuoi), 'Hỏi Thầy: trang công khai không được gọi API/LLM');
}

// escape: tên độc hại đi qua MỌI chỗ
const f = fx('adb-maiwenn.json');
const hang = {
  ...f.hang,
  name: `Evil <script>alert(1)</script> "x" & 'y'`,
  occupation: '<img src=x onerror=alert(2)>',
};
const m = dungMoHinh(hang, f.hoSo, 2026);
const { html } = trangNguoiHtml(m);
ok(!html.includes('<script>alert(1)'), 'escape: <script> từ tên lọt ra HTML');
ok(!html.includes('<img src=x'), 'escape: <img> từ nghề lọt ra HTML');
const ldRaw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1];
ok(!ldRaw.includes('</'), 'escape: JSON-LD chứa "</" thô');
ok(JSON.parse(ldRaw)['@graph'][0].name === hang.name, 'escape: JSON-LD làm hỏng tên');
ok(/<title>[^<]*&lt;script&gt;/.test(html), 'escape: <title> không escape');

// ── hub + sitemap + bảng slug cũ (data/kho/hub.tsv.gz sinh bằng scripts/kho/dung-hub.mjs) ──
{
  const {
    timHub,
    trangHubHtml,
    demHub,
    slugIndex,
    traSlug,
    bo,
    MOI_TRANG,
    SITEMAP_MOI_TEP,
    duongTepSitemap,
  } = await import(path.join(R, 'lib/kho/hub.ts'));
  const { KHO_SLUG } = await import(path.join(R, 'lib/kho/slug.mjs'));
  const nc = demHub('nghiem-chung');
  const xd = demHub('xac-dinh-gio-sinh');
  ok(nc > 30000 && xd > 250000, `hub: số người bất thường (nghiem-chung ${nc}, xac-dinh ${xd})`);
  const a = timHub('nghiem-chung', '', 1);
  ok(a.dong.length === MOI_TRANG && a.tong === nc, 'hub: trang 1 sai số dòng/tổng');
  ok(
    a.dong.every((d) => KHO_SLUG.test(d.slug)),
    'hub: có slug sai khuôn'
  );
  ok(
    timHub('nghiem-chung', '', 99999999).trang === a.soTrang,
    'hub: trang quá lớn phải kẹp về trang cuối'
  );
  ok(timHub('nghiem-chung', '', -5).trang === 1, 'hub: trang âm phải về 1');
  const q = timHub('xac-dinh-gio-sinh', 'nguyen', 1);
  ok(
    q.tong > 50 && q.dong.every((d) => bo(d.ten).includes('nguyen')),
    'hub: tìm "nguyen" không ra người'
  );
  ok(timHub('xac-dinh-gio-sinh', 'Nguyễn', 1).tong === q.tong, 'hub: tìm có dấu ≠ không dấu');
  ok(timHub('nghiem-chung', 'zzzzqqqq-khong-co', 1).dong.length === 0, 'hub: từ khoá lạ phải rỗng');
  // mỗi slug chỉ thuộc MỘT mục; index ⊆ mục của nó; tệp sitemap ≤ trần
  const sn = new Set(slugIndex('nghiem-chung'));
  const sx = slugIndex('xac-dinh-gio-sinh');
  ok(
    sx.every((x) => !sn.has(x)),
    'sitemap: một slug nằm ở cả hai mục'
  );
  ok(
    Math.ceil(sx.length / SITEMAP_MOI_TEP) <= 2 && Math.ceil(sn.size / SITEMAP_MOI_TEP) === 1,
    'sitemap: số tệp ngoài dự kiến (1 + 2)'
  );
  // tệp sitemap phần 2… khai báo bằng đường dẫn SẠCH `/sitemap-<mục>-<p>.xml` (GSC từ chối `?p=` khi nộp tay) ⇒ PHẢI có rewrite trong next.config.mjs
  // trỏ về đúng `/sitemap-<mục>?p=<p>`; thiếu rewrite = sitemap index liệt kê URL 404.
  {
    const { createRequire } = await import('node:module');
    const { match, compile } = createRequire(import.meta.url)('next/dist/compiled/path-to-regexp');
    const rw = await (await import(path.join(R, 'next.config.mjs'))).default.rewrites();
    const tat = Array.isArray(rw)
      ? rw
      : [...(rw.beforeFiles || []), ...(rw.afterFiles || []), ...(rw.fallback || [])];
    const dich = (url) => {
      for (const r of tat) {
        const m = match(r.source)(url);
        if (m)
          return (
            compile(r.destination.split('?')[0])(m.params) +
            (r.destination.includes('?')
              ? '?' + r.destination.split('?')[1].replace(/:(\w+)/g, (_, k) => m.params[k])
              : '')
          );
      }
      return null;
    };
    for (const muc of ['nghiem-chung', 'xac-dinh-gio-sinh']) {
      const tep = Math.ceil(slugIndex(muc).length / SITEMAP_MOI_TEP);
      for (let n = 2; n <= Math.max(tep, 2); n++)
        ok(
          dich(duongTepSitemap(muc, n)) === `/sitemap-${muc}?p=${n}`,
          `sitemap: ${duongTepSitemap(muc, n)} (URL sitemap index liệt kê) không rewrite về ?p=${n} trong next.config.mjs`
        );
      ok(
        dich(`/sitemap-${muc}-abc.xml`) === null,
        `sitemap: /sitemap-${muc}-abc.xml bị rewrite nuốt (phải chỉ nhận chữ số)`
      );
    }
  }
  // HTML: q độc hại bị escape; q ⇒ noindex; trang gốc ⇒ index + canonical đúng
  const htmlXau = trangHubHtml(
    'nghiem-chung',
    '"><script>alert(1)</script>',
    timHub('nghiem-chung', 'x', 1)
  ).html;
  ok(!htmlXau.includes('<script>alert(1)'), 'hub: q lọt ra HTML chưa escape');
  ok(htmlXau.includes('content="noindex, follow"'), 'hub: trang tìm kiếm phải noindex');
  const goc = trangHubHtml('nghiem-chung', '', a).html;
  ok(
    goc.includes('<link rel="canonical" href="https://www.tuviminhbao.com/nghiem-chung">') &&
      goc.includes('content="index, follow'),
    'hub: trang gốc canonical/index sai'
  );
  ok(
    trangHubHtml('nghiem-chung', '', timHub('nghiem-chung', '', 3)).html.includes(
      'rel="canonical" href="https://www.tuviminhbao.com/nghiem-chung?trang=3"'
    ),
    'hub: canonical trang 3 sai'
  );
  // ── lọc nghề + nước (cột 8-9 của hub.tsv.gz + data/kho/loc.json, sinh bằng scripts/kho/dung-loc.mjs) ──
  {
    const { chuanLoc, locHub } = await import(path.join(R, 'lib/kho/hub.ts'));
    const { maNghe } = await import(path.join(R, 'scripts/kho/loc-nhom.mjs'));
    const { gunzipSync } = await import('node:zlib');
    const loc = locHub();
    const maN = new Set(loc.nghe.map((x) => x.m));
    const maQ = new Set(loc.nuoc.map((x) => x.m));
    ok(
      maN.size === loc.nghe.length && maQ.size === loc.nuoc.length,
      'lọc: mã nhóm trùng nhau trong loc.json'
    );
    ok(maN.has('khac') && maQ.has('khac'), 'lọc: thiếu nhóm khac');
    ok(
      loc.nghe.length >= 25 && loc.nuoc.length >= 35,
      `lọc: số nhóm bất thường (${loc.nghe.length} nghề, ${loc.nuoc.length} nước)`
    );
    // tệp hub: mỗi dòng đủ 9 cột, mã nằm trong loc.json, mã nghề == phân loại LẠI từ nhãn nghề (cột 5) ⇒ tệp và bảng luật không trôi nhau
    const dong = gunzipSync(fs.readFileSync(path.join(R, 'data/kho/hub.tsv.gz')))
      .toString('utf8')
      .split('\n')
      .filter(Boolean);
    let thieuCot = 0,
      laNghe = 0,
      laNuoc = 0,
      lech = 0;
    const dn = new Map(),
      dq = new Map();
    for (const l of dong) {
      const f = l.split('\t');
      if (f.length < 9) {
        thieuCot++;
        continue;
      }
      if (!maN.has(f[7])) laNghe++;
      if (!maQ.has(f[8])) laNuoc++;
      if (maNghe(f[4]) !== f[7]) lech++;
      const k = f[1];
      dn.set(f[7] + k, (dn.get(f[7] + k) ?? 0) + 1);
      dq.set(f[8] + k, (dq.get(f[8] + k) ?? 0) + 1);
    }
    ok(
      thieuCot === 0,
      `lọc: ${thieuCot} dòng hub thiếu cột 8-9 (chạy scripts/kho/dung-loc.mjs --ghi sau dung-hub.mjs)`
    );
    ok(laNghe === 0 && laNuoc === 0, `lọc: mã ngoài loc.json (nghề ${laNghe}, nước ${laNuoc})`);
    ok(
      lech === 0,
      `lọc: ${lech} dòng có mã nghề ≠ phân loại lại từ nhãn (bảng luật loc-nhom.mjs và hub.tsv.gz trôi nhau)`
    );
    ok(
      loc.nghe.every(
        (x) => (dn.get(x.m + 'n') ?? 0) === x.n[0] && (dn.get(x.m + 'x') ?? 0) === x.n[1]
      ) &&
        loc.nuoc.every(
          (x) => (dq.get(x.m + 'n') ?? 0) === x.n[0] && (dq.get(x.m + 'x') ?? 0) === x.n[1]
        ),
      'lọc: số người trong loc.json ≠ số đếm lại từ hub.tsv.gz'
    );
    // lọc đúng: mọi người trả về đúng nhóm/nước (so brute-force), tổng khớp loc.json; kết hợp = giao
    const tv = new Map(
      dong.map((l) => {
        const f = l.split('\t');
        return [f[0], f];
      })
    );
    const lay = (muc, o) => {
      const r = [];
      for (let t = 1, st = 1; t <= st; t++) {
        const k = timHub(muc, o.q ?? '', t, o);
        st = k.soTrang;
        r.push(...k.dong);
        if (t >= 3) break;
      }
      return r;
    };
    const bd = timHub('nghiem-chung', '', 1, { nghe: 'bong-da' });
    ok(
      bd.tong === loc.nghe.find((x) => x.m === 'bong-da').n[0] && bd.tong > 100,
      `lọc: nghe=bong-da trả ${bd.tong} ≠ loc.json`
    );
    ok(
      lay('nghiem-chung', { nghe: 'bong-da' }).every((d) => tv.get(d.slug)[7] === 'bong-da'),
      'lọc: nghe=bong-da lẫn nhóm khác'
    );
    const hk = timHub('xac-dinh-gio-sinh', '', 1, { nuoc: 'hoa-ky' });
    ok(
      hk.tong === loc.nuoc.find((x) => x.m === 'hoa-ky').n[1] &&
        lay('xac-dinh-gio-sinh', { nuoc: 'hoa-ky' }).every((d) => tv.get(d.slug)[8] === 'hoa-ky'),
      'lọc: nuoc=hoa-ky sai'
    );
    const gx = timHub('xac-dinh-gio-sinh', 'a', 1, { nghe: 'dien-vien', nuoc: 'hoa-ky' });
    const gxTay = dong
      .map((l) => l.split('\t'))
      .filter(
        (f) => f[1] === 'x' && f[7] === 'dien-vien' && f[8] === 'hoa-ky' && bo(f[3]).includes('a')
      ).length;
    ok(gx.tong === gxTay && gx.tong > 100, `lọc: nghe+nuoc+q trả ${gx.tong} ≠ đếm tay ${gxTay}`);
    ok(
      gx.tong < timHub('xac-dinh-gio-sinh', 'a', 1, { nghe: 'dien-vien' }).tong &&
        gx.tong < hk.tong,
      'lọc: kết hợp phải thu hẹp hơn từng bộ lọc riêng'
    );
    // mã lạ ⇒ bỏ lọc, không lỗi; lọc không đổi phân trang gốc
    for (const rac of [
      'zzz',
      '',
      '__proto__',
      'constructor',
      '"><script>alert(1)</script>',
      'a'.repeat(5000),
      'BONG-DA',
    ]) {
      const r = timHub('nghiem-chung', '', 1, { nghe: rac, nuoc: rac });
      ok(
        r.tong === nc && r.nghe === '' && r.nuoc === '',
        `lọc: mã lạ «${rac.slice(0, 20)}» không bị bỏ lọc (${r.tong}/${nc})`
      );
    }
    ok(
      chuanLoc('bong-da', 'zzz').nghe === 'bong-da' && chuanLoc('bong-da', 'zzz').nuoc === '',
      'lọc: chuanLoc phải giữ mã đúng, bỏ mã sai'
    );
    // HTML: noindex + canonical về hub gốc khi có ?nghe/?nuoc (kể cả trang 2); mã đã chọn được chọn sẵn; link phân trang giữ bộ lọc; không có ?nghe= trong sitemap
    const lo = trangHubHtml(
      'nghiem-chung',
      '',
      timHub('nghiem-chung', '', 2, { nghe: 'bong-da', nuoc: 'phap' })
    ).html;
    ok(
      lo.includes('content="noindex, follow"') &&
        lo.includes('<link rel="canonical" href="https://www.tuviminhbao.com/nghiem-chung">'),
      'lọc: trang lọc phải noindex + canonical về hub gốc'
    );
    ok(
      /<option value="bong-da" selected>/.test(lo) && /<option value="phap" selected>/.test(lo),
      'lọc: mã đã chọn không được chọn sẵn trong form'
    );
    ok(
      lo.includes('href="/nghiem-chung?nghe=bong-da&amp;nuoc=phap&amp;trang=3"'),
      'lọc: link phân trang mất bộ lọc'
    );
    ok(
      /<form class="hub-q" method="get"/.test(lo) &&
        lo.includes('name="nghe"') &&
        lo.includes('name="nuoc"'),
      'lọc: form GET thiếu select nghe/nuoc'
    );
    const gocHtml = trangHubHtml('nghiem-chung', '', timHub('nghiem-chung', '', 1)).html;
    ok(
      gocHtml.includes('content="index, follow') && !gocHtml.includes(' selected>'),
      'lọc: hub gốc vẫn phải index và không chọn sẵn mã nào'
    );
    const lac = trangHubHtml(
      'nghiem-chung',
      '',
      timHub('nghiem-chung', '', 1, {
        nghe: '"><script>alert(7)</script>',
        nuoc: '<img src=x onerror=alert(8)>',
      })
    ).html;
    ok(
      !lac.includes('<script>alert(7)') &&
        !lac.includes('<img src=x') &&
        lac.includes('content="index, follow'),
      'lọc: mã lạ lọt ra HTML hoặc làm đổi robots'
    );
    const lacQ = trangHubHtml(
      'xac-dinh-gio-sinh',
      '"><img src=x onerror=alert(9)>',
      timHub('xac-dinh-gio-sinh', 'x', 1, { nghe: 'bong-da' })
    ).html;
    ok(!lacQ.includes('<img src=x onerror'), 'lọc: q lọt ra HTML khi đi cùng bộ lọc');
    ok(
      slugIndex('nghiem-chung').every((x) => !x.includes('?')),
      'sitemap: có URL chứa query'
    );
  }

  // bảng slug cũ phải khớp hub: slug mới có trong hub VÀ cùng mục (nếu không, 308 đẩy sang một mục rồi mục kia 308 lại ⇒ vòng)
  const sc = path.join(R, 'data/kho/slug-cu.json');
  if (fs.existsSync(sc)) {
    let lech = 0;
    for (const [cu, [moi, m]] of Object.entries(JSON.parse(fs.readFileSync(sc, 'utf8')))) {
      const t = traSlug(moi);
      if (!t || t.muc !== m) {
        lech++;
        if (lech <= 3)
          bad(`slug-cu «${cu}» → «${moi}» (${m}) không khớp hub (${t ? t.muc : 'không có'})`);
      }
    }
    ok(lech === 0, `slug-cu ↔ hub: ${lech} dòng lệch`);
  }
}

if (fail) {
  console.error(`\n${fail} lỗi.`);
  process.exit(1);
}
console.log(
  '✅ check:khotrang — 2 hàng thật (adb + doan) dựng đủ 23 chương, đúng Mệnh/cục/Thân của file, escape an toàn.'
);
