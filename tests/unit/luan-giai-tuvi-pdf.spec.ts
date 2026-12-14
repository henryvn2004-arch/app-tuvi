// Trang "Luận Giải Tử Vi" — PDF + email PDF cho người ĐÃ MUA. Thuần Node: fetch bị thay bằng bản giả.
// Khoá: (1) 401 khi chưa đăng nhập, (2) slug lá số khác ⇒ 400, (3) chưa mua ⇒ 402 và KHÔNG ra PDF/không gửi thư,
// (4) đã mua ⇒ PDF đủ 23 chương, (5) không bao giờ trừ/hoàn Lượng, (6) email: công tắc tắt ⇒ 503, chống trùng theo (user, slug).
import './_sb-env';
import './_resend-env';
import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { join } from 'path';
import { NextRequest } from 'next/server';
import { POST as pdfPost } from '@/app/api/luan-giai-tuvi/pdf/route';
import { POST as emailPost, GET as emailProbe } from '@/app/api/luan-giai-tuvi/email-pdf/route';
import { luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';
import { prepareLuanGiaiTuviPdf, chapterToPlain } from '@/lib/composer/luan-giai-tuvi-pdf';
import { computeLaso, formatLaSoV2 } from '@/lib/engine/laso';

const req = createRequire(join(process.cwd(), 'package.json'));
const VT = req('./public/tools-shared/vn-timezone.js');

const NAM_XEM = 2026;
const G = 'nu' as const;
const vn = VT.toVnHour(8, 30, 420, 15, 3, 1990);
const BIRTH = { day: 15, month: 3, year: 1990, hour: vn.h, minute: vn.m, country: 'VN', tz: null };
const TEXT = formatLaSoV2(
  computeLaso({ day: 15, month: 3, year: 1990, hourBranch: VT.hourMinToGioIdx(vn.h, vn.m), gender: G, lich: 'vn' }, NAM_XEM).ls!,
);

interface Net {
  calls: string[];
  owned: Set<string>;
  addCredits: number;
  switchOn: boolean;
  email: string;
  logged: Set<string>;
  resendSent: { to: unknown; subject: unknown; attachments: { filename: string }[] }[];
}
let net: Net;
const realFetch = globalThis.fetch;

test.beforeEach(() => {
  net = { calls: [], owned: new Set(), addCredits: 0, switchOn: false, email: 'khach@example.com', logged: new Set(), resendSent: [] };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('data:')) return realFetch(input, init); // yoga-layout (react-pdf) nạp wasm bằng fetch(data:…)
    net.calls.push(url);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
    if (url.includes('/auth/v1/user')) {
      const h = new Headers(init?.headers);
      return h.get('authorization') === 'Bearer good' ? json({ id: 'u1', email: net.email, is_anonymous: false }) : json({}, 401);
    }
    if (url.includes('/rpc/add_credits')) {
      net.addCredits++;
      return json({});
    }
    if (url.includes('app_config?key=eq.luan_giai_tuvi.email_pdf')) return json(net.switchOn ? [{ value: 'on' }] : []);
    if (url.includes('credit_transactions') && url.includes('slug=in.(')) {
      const hit = [...net.owned].some((s) => decodeURIComponent(url).includes(`"${s}"`));
      return json(hit ? [{ id: 1 }] : []);
    }
    if (url.includes('/rest/v1/email_log')) {
      if (init?.method === 'POST') {
        const k = JSON.parse(String(init.body)).dedupe_key as string;
        if (net.logged.has(k)) return json([]);
        net.logged.add(k);
        return json([{ id: 1 }]);
      }
      return json({});
    }
    if (url.includes('api.resend.com')) {
      net.resendSent.push(JSON.parse(String(init?.body)));
      return json({ id: 'rs_1' });
    }
    return json([]);
  }) as typeof fetch;
});
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

const good = (over: Record<string, unknown> = {}) => ({
  slug: luanGiaiTuviSlug(TEXT, G, NAM_XEM),
  laSoText: TEXT,
  gioiTinh: G,
  namXem: NAM_XEM,
  birth: BIRTH,
  hoTen: 'Minh Anh',
  ngaySinh: '15/3/1990',
  ...over,
});
const mk = (path: string, body: Record<string, unknown>, auth: string | null = 'good') =>
  new NextRequest(`http://localhost/api/luan-giai-tuvi/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
    body: JSON.stringify(body),
  });

test('chưa đăng nhập ⇒ 401 ở cả hai route, không đụng sổ tiền', async () => {
  expect((await pdfPost(mk('pdf', good(), null))).status).toBe(401);
  expect((await emailPost(mk('email-pdf', good(), null))).status).toBe(401);
  expect(net.calls.some((u) => u.includes('credit_transactions'))).toBe(false);
});

test('slug của lá số khác ⇒ 400 (đem slug đã mua sang lá số khác)', async () => {
  const other = luanGiaiTuviSlug('lá số khác', G, NAM_XEM);
  net.owned.add(other);
  net.switchOn = true;
  expect((await pdfPost(mk('pdf', good({ slug: other })))).status).toBe(400);
  expect((await emailPost(mk('email-pdf', good({ slug: other })))).status).toBe(400);
  expect(net.resendSent).toHaveLength(0);
});

test('CHƯA MUA ⇒ 402, không ra PDF, không gửi thư (kể cả vừa mua lá số KHÁC — không có đường lùi 20 phút)', async () => {
  net.owned.add(luanGiaiTuviSlug('lá số khác', G, NAM_XEM));
  net.switchOn = true;
  const r = await pdfPost(mk('pdf', good()));
  expect(r.status).toBe(402);
  expect(r.headers.get('content-type') || '').not.toContain('pdf');
  expect((await emailPost(mk('email-pdf', good()))).status).toBe(402);
  expect(net.resendSent).toHaveLength(0);
  expect(net.addCredits).toBe(0);
});

test('ĐÃ MUA ⇒ soạn đủ 23 chương, đúng thứ tự, văn thường (không còn dấu markdown)', async () => {
  const prep = await prepareLuanGiaiTuviPdf('u1', (net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM)), good()));
  expect(prep.ok).toBe(true);
  if (!prep.ok) return;
  expect(prep.input.phans).toHaveLength(23);
  expect(prep.input.title).toBe('Luận Giải Tử Vi');
  for (const p of prep.input.phans) {
    expect(p.title).toBeTruthy();
    expect(p.text.length, `chương ${p.title} rỗng`).toBeGreaterThan(100);
    expect(p.text).not.toMatch(/\*\*|^>|undefined|NaN|\[object/m);
  }
  expect(chapterToPlain('| A | B |\n|---|---|\n| 1 | 2 |\n\n**Đậm** thường → xong')).toBe('A · B\n1 · 2\n\nĐậm thường › xong');
});

test('ĐÃ MUA ⇒ route PDF trả file PDF thật (bìa + mục lục + 23 chương), không tự trừ/hoàn Lượng', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const r = await pdfPost(mk('pdf', good()));
  expect(r.status).toBe(200);
  expect(r.headers.get('content-type')).toBe('application/pdf');
  const buf = Buffer.from(await r.arrayBuffer());
  expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(buf.length).toBeGreaterThan(20_000);
  expect((buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length).toBeGreaterThanOrEqual(25);
  expect(net.addCredits).toBe(0);
});

test('email: công tắc app_config thiếu/tắt ⇒ 503 và KHÔNG gửi (fail-closed)', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  const r = await emailPost(mk('email-pdf', good()));
  expect(r.status).toBe(503);
  expect(net.resendSent).toHaveLength(0);
});

test('email: bật + đã mua ⇒ gửi MỘT thư kèm PDF; bấm lại cùng lá số không gửi lần hai', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  net.switchOn = true;
  const r1 = await emailPost(mk('email-pdf', good()));
  expect(r1.status).toBe(200);
  expect(net.resendSent).toHaveLength(1);
  expect(net.resendSent[0].attachments[0].filename).toBe('luan-giai-tu-vi-minh-bao.pdf');
  expect([...net.logged][0]).toBe(`pdf-luan-giai-tuvi-u1-${luanGiaiTuviSlug(TEXT, G, NAM_XEM)}`);
  const r2 = await emailPost(mk('email-pdf', good()));
  expect(r2.status).toBe(200);
  expect((await r2.json()).duplicate).toBe(true);
  expect(net.resendSent).toHaveLength(1);
  expect(net.addCredits).toBe(0);
});

test('email: tài khoản không có hộp thư thật (email bóng của kênh chat) ⇒ 400, không gửi', async () => {
  net.owned.add(luanGiaiTuviSlug(TEXT, G, NAM_XEM));
  net.switchOn = true;
  net.email = 'zalo.123@chat.tuviminhbao.com';
  expect((await emailPost(mk('email-pdf', good()))).status).toBe(400);
  expect(net.resendSent).toHaveLength(0);
});

test('GET dò công tắc: thiếu khoá = tắt, bật = true (trang dựa vào đó để hiện nút email)', async () => {
  expect((await (await emailProbe()).json()).enabled).toBe(false);
  net.switchOn = true;
  expect((await (await emailProbe()).json()).enabled).toBe(true);
});
