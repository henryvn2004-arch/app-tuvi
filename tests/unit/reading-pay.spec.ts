// Mua thẳng bản luận bằng PayPal: chốt đơn (fetch giả — không mạng, không khoá thật), chuyển hướng theo công tắc, hợp đồng SQL.
import './_reading-env';
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { NextRequest } from 'next/server';
import { settleReadingOrder, hiddenWalletBlocked } from '@/lib/billing/reading';
import { maybeTopupRedirect, topupRedirectTarget, READING_LANDING } from '@/lib/billing/reading-redirect';
import { signReadingToken, readReadingToken, LINK_TTL_MS } from '@/lib/billing/reading-link';
import { renderReadingLinkMail } from '@/lib/email/reading-link-mail';

const real = globalThis.fetch;
type Call = { url: string; method: string; body: any };
let calls: Call[] = [];
function fake(opts: {
  customId?: string; value?: string; currency?: string; status?: string; captureStatus?: string; rpc?: { settled: boolean; reason: string };
}) {
  const cap = { id: 'CAP1', status: opts.captureStatus || 'COMPLETED', amount: { value: opts.value || '9.00', currency_code: 'USD' } };
  const order = (status: string) => ({
    status,
    payer: { email_address: 'a@b.co' },
    purchase_units: [{
      custom_id: opts.customId ?? 'read|11111111-1111-1111-1111-111111111111',
      amount: { value: opts.value || '9.00', currency_code: opts.currency || 'USD' },
      ...(status === 'COMPLETED' ? { payments: { captures: [cap] } } : {}),
    }],
  });
  calls = [];
  globalThis.fetch = (async (input: any, init: any = {}) => {
    const url = String(input);
    const method = init.method || 'GET';
    calls.push({ url, method, body: init.body ? (() => { try { return JSON.parse(init.body); } catch { return init.body; } })() : null });
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (url.includes('/v1/oauth2/token')) return json({ access_token: 't' });
    if (url.endsWith('/capture')) return json(order('COMPLETED'));
    if (url.includes('/v2/checkout/orders/')) return json(order(opts.status || 'APPROVED'));
    if (url.includes('/rest/v1/reading_orders')) return json([{ usd_cents: 900, credits: 40, user_id: 'u1' }]);
    if (url.includes('/rpc/reading_settle')) return json([opts.rpc || { settled: true, reason: 'ok' }]);
    return json([]);
  }) as typeof fetch;
}
const did = (s: string) => calls.some((c) => c.url.includes(s));
test.afterEach(() => { globalThis.fetch = real; });

test.describe('chốt đơn mua thẳng', () => {
  test('APPROVED đúng giá ⇒ capture rồi RPC với đúng cent + USD', async () => {
    fake({});
    const r = await settleReadingOrder('ORDER123');
    expect(r).toMatchObject({ ok: true, settled: true });
    expect(did('/capture')).toBe(true);
    const rpc = calls.find((c) => c.url.includes('/rpc/reading_settle'))!;
    expect(rpc.body).toMatchObject({ p_paid_cents: 900, p_currency: 'USD', p_capture_id: 'CAP1', p_amount_vnd: 225000 });
  });
  test('lệch giá hoặc sai tiền tệ ⇒ KHÔNG capture, không ghi sổ', async () => {
    for (const bad of [{ value: '8.99' }, { currency: 'VND' }]) {
      fake(bad);
      const r = await settleReadingOrder('ORDER123');
      expect(r).toMatchObject({ settled: false, reason: 'amount_mismatch' });
      expect(did('/capture')).toBe(false);
      expect(did('/rpc/')).toBe(false);
    }
  });
  test('capture còn PENDING ⇒ chưa mở khoá', async () => {
    fake({ status: 'COMPLETED', captureStatus: 'PENDING' });
    expect(await settleReadingOrder('ORDER123')).toMatchObject({ settled: false, reason: 'capture_pending' });
    expect(did('/rpc/')).toBe(false);
  });
  test('đơn nạp Lượng (không phải read|) ⇒ từ chối, không capture', async () => {
    fake({ customId: 'topup-goi|u1' });
    expect(await settleReadingOrder('ORDER123')).toMatchObject({ ok: false, reason: 'not_reading_order' });
    expect(did('/capture')).toBe(false);
  });
  test('webhook gửi lại (already_settled) vẫn là thành công; thu hai lần thì không chốt', async () => {
    fake({ status: 'COMPLETED', rpc: { settled: false, reason: 'already_settled' } });
    expect(await settleReadingOrder('ORDER123')).toMatchObject({ ok: true, settled: true });
    fake({ status: 'COMPLETED', rpc: { settled: false, reason: 'order_paid_other_capture' } });
    const err = console.error; let logged = '';
    console.error = (...a) => { logged += a.join(' '); };
    try {
      expect(await settleReadingOrder('ORDER123')).toMatchObject({ settled: false });
    } finally { console.error = err; }
    expect(logged).toContain('order_paid_other_capture');
  });
  test('mã đơn lạ ⇒ không gọi mạng', async () => {
    fake({});
    expect(await settleReadingOrder('../x')).toMatchObject({ ok: false, reason: 'bad_order_id' });
    expect(calls.length).toBe(0);
  });
});

test.describe('chuyển hướng theo công tắc', () => {
  const req = (p: string) => new NextRequest('https://www.tuviminhbao.com' + p);
  test('BẬT ⇒ 307 về trang mua (giữ ngôn ngữ); TẮT hoặc lỗi ⇒ như cũ', async () => {
    const r = await maybeTopupRedirect(req('/ja/topup.html?a=1'), async () => true);
    expect(r?.status).toBe(307);
    expect(new URL(r!.headers.get('location')!).pathname).toBe('/ja' + READING_LANDING);
    expect(await maybeTopupRedirect(req('/topup.html'), async () => false)).toBeNull();
    const err = console.error; console.error = () => {};
    try { expect(await maybeTopupRedirect(req('/app/nap-luong'), async () => { throw new Error('x'); })).toBeNull(); }
    finally { console.error = err; }
    expect(topupRedirectTarget('/payment-success.html')).toBeNull();
  });
});

test.describe('hợp đồng SQL + nối dây', () => {
  const sql = readFileSync('_patches/migration-reading-orders-paypal.sql', 'utf8');
  test('mutex UNIQUE, khoá dòng, so đúng tiền, sổ tổng 0, không đụng số dư, chỉ service_role', () => {
    expect(sql).toMatch(/unique index[^;]*paypal_capture_id/i);
    expect(sql).toMatch(/for update/i);
    // khoá theo (user, slug) TRƯỚC khi kiểm "đã mở" — hai đơn cùng lá số không cùng qua được
    expect(sql.indexOf('pg_advisory_xact_lock')).toBeGreaterThan(0);
    expect(sql.indexOf('pg_advisory_xact_lock')).toBeLessThan(sql.indexOf('select 1 from credit_transactions ct'));
    expect(sql).toMatch(/coalesce\(p_paid_cents, 0\) <> o\.usd_cents/);
    expect(sql).toMatch(/o\.credits, 'reading_sale'/);
    expect(sql).toContain("type in (''topup'',''reading_sale'')");
    expect(sql).not.toMatch(/trigger_referral/);
    expect(sql).toMatch(/-o\.credits, o\.tool_type/);
    expect(sql).not.toMatch(/update\s+user_credits/i);
    expect(sql).toMatch(/revoke all on function public\.reading_settle/);
    expect(sql).toMatch(/set search_path = public, pg_temp/);
  });
  test('giá lấy từ DB, công tắc mặc định tắt, webhook rẽ nhánh read|', () => {
    const route = readFileSync('app/api/reading-pay/route.ts', 'utf8');
    expect(route).not.toMatch(/body\.(amount|price|usd|cents)/i);
    expect(route).toContain('getToolPrice(toolId)');
    expect(readFileSync('lib/billing/reading.ts', 'utf8')).toContain('getConfigValue<boolean>(READING_FLAG, false)');
    const hook = readFileSync('app/api/paypal-webhook/route.ts', 'utf8');
    expect(hook.indexOf('verifyPayPalWebhook(')).toBeLessThan(hook.indexOf('settleReadingOrder(orderId)'));
    expect(hook).toContain('customId.startsWith(CUSTOM_PREFIX)');
  });
});

test.describe('ví Lượng ẩn khi mua thẳng bật', () => {
  function world(flag: boolean, everPaid: boolean) {
    calls = [];
    globalThis.fetch = (async (input: any) => {
      const url = String(input);
      calls.push({ url, method: 'GET', body: null });
      const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
      if (url.includes('app_config?key=eq.billing.reading_checkout_enabled')) return json([{ value: flag }]);
      if (url.includes('app_config?key=eq.storefront.reading_mode')) return json([{ value: true }]);
      if (url.includes('credit_transactions')) return json(everPaid ? [{ id: '1' }] : []);
      return json([]);
    }) as typeof fetch;
  }
  test('bật + chưa từng nạp thật ⇒ chặn; bật + đã nạp ⇒ trừ được; tắt ⇒ như cũ', async () => {
    world(true, false);
    expect(await hiddenWalletBlocked('u')).toBe(true);
    // chỉ tính nạp thật: topup / reading_sale, không tính sandbox hay quà
    expect(calls.find((c) => c.url.includes('credit_transactions'))!.url).toContain('type=in.(topup,reading_sale)');
    world(true, true);
    expect(await hiddenWalletBlocked('u')).toBe(false);
    world(false, false);
    expect(await hiddenWalletBlocked('u')).toBe(false);
  });
  test('server chặn ở đường deduct, TRƯỚC khi trừ, SAU kiểm đã sở hữu', () => {
    const src = readFileSync('app/api/payment/route.ts', 'utf8');
    const d = src.slice(src.indexOf('async function handleDeduct'));
    expect(d.indexOf('hiddenWalletBlocked(user.id)')).toBeGreaterThan(d.indexOf('alreadyPaid: true'));
    expect(d.indexOf('hiddenWalletBlocked(user.id)')).toBeLessThan(d.indexOf("rpc('deduct_credits'"));
  });
});

test.describe('link email mở lại bản luận', () => {
  test('gửi hỏng (thiếu RESEND_API_KEY, Resend từ chối) phải được log: hàm gửi trả ok:false chứ không ném lỗi', () => {
    const src = readFileSync('lib/billing/reading.ts', 'utf8');
    expect(src).toContain("if (!sent.ok && sent.reason !== 'duplicate') console.error(");
    expect(readFileSync('lib/email/send.ts', 'utf8')).toContain("return { ok: false, reason: 'not_configured' }");
  });
  const id = '11111111-1111-1111-1111-111111111111';
  test('token đúng mở đúng đơn; sửa/hết hạn/lạ ⇒ null', () => {
    const t = signReadingToken(id, 1000);
    expect(readReadingToken(t, 2000)).toBe(id);
    expect(readReadingToken(t, 1000 + LINK_TTL_MS + 1)).toBeNull();
    expect(readReadingToken(t.replace(id, '22222222-2222-2222-2222-222222222222'), 2000)).toBeNull();
    expect(readReadingToken(t.slice(0, -2) + 'zz', 2000)).toBeNull();
    expect(readReadingToken('x.y.z')).toBeNull();
  });
  test('email không nhắc Lượng; gửi lại trả cùng một câu (chống dò email)', () => {
    const m = renderReadingLinkMail(['https://x/a']);
    expect(m.html + m.subject).not.toMatch(/Lượng|credit/i);
    const src = readFileSync('app/api/reading-pay/link/route.ts', 'utf8');
    const post = src.slice(src.indexOf('export async function POST'));
    expect(post.match(/return ok\(/g)?.length).toBe(1);
    expect(post).toContain('waitUntil(');
  });
});
