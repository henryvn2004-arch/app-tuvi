// Đợt 4 — mua lẻ "Luận Giải Tử Vi" bằng email + PayPal USD, KHÔNG cần tài khoản. Thuần Node: Supabase (PostgREST),
// PayPal và Resend đều là bản giả trong bộ nhớ. Bản giả PostgREST TÔN TRỌNG bộ lọc của PATCH (eq / is.null / in.(…))
// và UNIQUE(paypal_capture_id) — chính các bộ lọc đó là mutex của cửa chốt, nên bài kiểm trùng/đua chỉ có nghĩa khi
// bản giả không "dễ dãi" hơn Postgres thật.
import './_sb-env';
import './_resend-env';
import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { join } from 'path';
import { NextRequest } from 'next/server';

process.env.ORDER_LINK_SECRET = 'test-secret-0123456789abcdef';
process.env.PAYPAL_WEBHOOK_ID = 'WH-TEST-0001';

import { POST as ORDER_POST, GET as ORDER_GET } from '@/app/api/luan-giai-tuvi/order/route';
import { POST as CAPTURE_POST } from '@/app/api/luan-giai-tuvi/order/capture/route';
import { POST as WEBHOOK_POST } from '@/app/api/paypal-webhook/route';
import { POST as LGT_POST } from '@/app/api/luan-giai-tuvi/route';
import { signLtvToken, verifyLtvToken, LTV_TOKEN_TTL_SEC } from '@/lib/billing/ltv-token';
import { settleLtvOrder, ltvOrderGrantsSlug, ltvOrdersForResend, usdFromCredits, usdFromConfig, RESEND_PER_EMAIL_PER_HOUR } from '@/lib/billing/ltv-orders';
import { defaultDeliveryDeps, deliverLtvOrder } from '@/lib/billing/ltv-delivery';
import { luanGiaiTuviSlug } from '@/lib/composer/luan-giai-tuvi-slug';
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
const SLUG = luanGiaiTuviSlug(TEXT, G, NAM_XEM);
// 190 Lượng × (39 USD / 800 Lượng của gói bậc hai FALLBACK) = 9.2625 ⇒ làm tròn LÊN cent.
const PRICE = '9.27';

type Row = Record<string, any>;
interface PPOrder {
  id: string;
  status: string;
  amount: string;
  custom_id: string;
  reference_id: string;
  capture: Row | null;
}
interface Net {
  flag: unknown;
  db: { ltv_orders: Row[]; ltv_resend_log: Row[]; email_log: Row[] };
  pp: Map<string, PPOrder>;
  ppCreates: Row[];
  claims: number; // số PATCH ltv_orders thực sự đổi được dòng sang paid/amount_mismatch
  mails: Row[];
  calls: string[];
  ppCaptureAmount: string | null; // ép PayPal "thu" số khác giá đơn (kiểm lệch tiền)
  priceUsd: unknown; // app_config[luan_giai_tuvi.price_usd] (null = thiếu khoá)
}
let net: Net;
const realFetch = globalThis.fetch;
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

function matches(row: Row, params: URLSearchParams): boolean {
  for (const [k, v] of params) {
    if (k === 'select' || k === 'limit' || k === 'order') continue;
    const dot = v.indexOf('.');
    const op = v.slice(0, dot);
    const val = v.slice(dot + 1);
    if (op === 'eq' && String(row[k]) !== val) return false;
    if (op === 'is' && val === 'null' && row[k] != null) return false;
    if (op === 'in' && !val.replace(/^\(|\)$/g, '').split(',').includes(String(row[k]))) return false;
    if (op === 'gte' && !(String(row[k]) >= val)) return false;
  }
  return true;
}

test.beforeEach(() => {
  net = {
    flag: 'on',
    db: { ltv_orders: [], ltv_resend_log: [], email_log: [] },
    pp: new Map(),
    ppCreates: [],
    claims: 0,
    mails: [],
    calls: [],
    ppCaptureAmount: null,
    priceUsd: null,
  };
  defaultDeliveryDeps.renderPdf = async () => ({ filename: 'x.pdf', base64: 'UERG' });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method || 'GET').toUpperCase();
    net.calls.push(`${method} ${url.pathname}`);
    const json = (b: unknown, status = 200) =>
      new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
    let body: any = null;
    try {
      body = init?.body ? JSON.parse(String(init.body)) : null;
    } catch {
      body = String(init?.body); // grant_type=client_credentials
    }

    // ── Supabase ──
    if (url.host === 'sb.test') {
      if (url.pathname === '/auth/v1/user') {
        return new Headers(init?.headers).get('authorization') === 'Bearer good' ? json({ id: 'u1' }) : json({}, 401);
      }
      const table = url.pathname.replace('/rest/v1/', '');
      if (table === 'app_config') {
        const key = url.searchParams.get('key');
        if (key === 'eq.luan_giai_tuvi.guest_checkout') return json(net.flag == null ? [] : [{ value: net.flag }]);
        if (key === 'eq.luan_giai_tuvi.price_usd') return json(net.priceUsd == null ? [] : [{ value: net.priceUsd }]);
        return json([]);
      }
      if (table === 'tool_pricing') return json([{ tool_id: 'luan-giai-tuvi', credits: 190, enabled: true, parts: 1 }]);
      if (table === 'credit_packages') return json([]); // ⇒ FALLBACK (bậc hai 39 USD / 800 Lượng)
      if (table === 'credit_transactions') return json([]);
      if (table === 'email_log') {
        if (method === 'POST') {
          if (net.db.email_log.some((r) => r.dedupe_key === body.dedupe_key)) return json([]);
          net.db.email_log.push(body);
          return json([body], 201);
        }
        return json([]);
      }
      if (table === 'ltv_orders' || table === 'ltv_resend_log') {
        const rows = net.db[table];
        if (method === 'POST') {
          const row = { id: table === 'ltv_orders' ? uuid() : ++seq, created_at: new Date().toISOString(), ...body };
          rows.push(row);
          return json([row], 201);
        }
        if (method === 'GET') {
          const hit = rows.filter((r) => matches(r, url.searchParams));
          return json(hit.slice(0, Number(url.searchParams.get('limit') || 1000)));
        }
        if (method === 'PATCH') {
          const hit = rows.filter((r) => matches(r, url.searchParams));
          if (hit.length && body.paypal_capture_id && rows.some((r) => !hit.includes(r) && r.paypal_capture_id === body.paypal_capture_id)) {
            return json({ code: '23505', message: 'duplicate key' }, 409);
          }
          for (const r of hit) Object.assign(r, body);
          if (table === 'ltv_orders' && body.paypal_capture_id) net.claims += hit.length;
          return json(hit.map((r) => ({ ...r })));
        }
      }
      return json([]);
    }

    // ── PayPal ──
    if (url.host.endsWith('paypal.com')) {
      if (url.pathname === '/v1/oauth2/token') return json({ access_token: 'pp-tok' });
      if (url.pathname === '/v1/notifications/verify-webhook-signature') return json({ verification_status: 'SUCCESS' });
      const view = (o: PPOrder) => ({
        id: o.id,
        status: o.status,
        purchase_units: [
          {
            reference_id: o.reference_id,
            custom_id: o.custom_id,
            amount: { currency_code: 'USD', value: o.amount },
            ...(o.capture ? { payments: { captures: [o.capture] } } : {}),
          },
        ],
        links: [{ rel: 'approve', href: `https://www.sandbox.paypal.com/checkoutnow?token=${o.id}` }],
      });
      if (url.pathname === '/v2/checkout/orders' && method === 'POST') {
        net.ppCreates.push(body);
        const u = body.purchase_units[0];
        const o: PPOrder = { id: `PP${++seq}`, status: 'CREATED', amount: u.amount.value, custom_id: u.custom_id, reference_id: u.reference_id, capture: null };
        net.pp.set(o.id, o);
        return json(view(o), 201);
      }
      const m = /^\/v2\/checkout\/orders\/([^/]+)(\/capture)?$/.exec(url.pathname);
      if (m) {
        const o = net.pp.get(m[1]);
        if (!o) return json({ name: 'RESOURCE_NOT_FOUND' }, 404);
        if (!m[2]) return json(view(o));
        if (o.status !== 'APPROVED') return json({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] }, 422);
        o.status = 'COMPLETED';
        o.capture = { id: `CAP${++seq}`, status: 'COMPLETED', custom_id: o.custom_id, amount: { currency_code: 'USD', value: net.ppCaptureAmount || o.amount } };
        return json(view(o), 201);
      }
    }

    // ── Resend ──
    if (url.host === 'api.resend.com') {
      net.mails.push(body);
      return json({ id: `re_${seq++}` });
    }
    return json({}, 404);
  }) as typeof fetch;
});
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

const goodOrder = (over: Record<string, unknown> = {}) => ({
  slug: SLUG,
  laSoText: TEXT,
  gioiTinh: G,
  namXem: NAM_XEM,
  birth: BIRTH,
  hoTen: 'Khách Thử',
  ngaySinh: '15/3/1990',
  form: { ngay: 15, thang: 3, nam: 1990, gioitinh: G },
  email: 'Khach@Example.com',
  consent: true,
  expectedPriceUsd: PRICE,
  ...over,
});
const post = (fn: (r: NextRequest) => Promise<Response>, path: string, body: unknown, headers: Record<string, string> = {}) =>
  fn(
    new NextRequest(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
const createOrder = (over: Record<string, unknown> = {}) => post(ORDER_POST, '/api/luan-giai-tuvi/order', goodOrder(over));
const approve = (ppId: string) => {
  net.pp.get(ppId)!.status = 'APPROVED';
};
const capture = (orderId: string, paypalOrderId: string) =>
  post(CAPTURE_POST, '/api/luan-giai-tuvi/order/capture', { orderId, paypalOrderId });
const webhook = (event: Record<string, unknown>) =>
  post(WEBHOOK_POST, '/api/paypal-webhook', JSON.stringify(event), {
    'paypal-auth-algo': 'SHA256withRSA',
    'paypal-cert-url': 'https://api.paypal.com/v1/notifications/certs/CERT-1',
    'paypal-transmission-id': 't-1',
    'paypal-transmission-sig': 'sig',
    'paypal-transmission-time': '2026-12-16T00:00:00Z',
  });
const lgt = (body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  post(LGT_POST, '/api/luan-giai-tuvi', body, headers);
const tick = () => new Promise((r) => setTimeout(r, 30));

/** Tạo đơn + khách duyệt trên PayPal. Trả { orderId, ppId }. */
async function createdAndApproved() {
  const res = await createOrder();
  expect(res.status).toBe(200);
  const d = await res.json();
  const ppId = net.db.ltv_orders.find((r) => r.id === d.orderId)!.paypal_order_id as string;
  approve(ppId);
  return { orderId: d.orderId as string, ppId };
}

// ── Mã mở lại ─────────────────────────────────────────────────────
test('mã mở lại: đúng slug thì qua; slug khác, sửa chữ ký, sửa hạn, hết hạn đều bị chặn', () => {
  const id = '00000000-0000-4000-8000-0000000000aa';
  const now = 1_800_000_000;
  const tok = signLtvToken(id, SLUG, now);
  expect(verifyLtvToken(tok, SLUG, now)).toEqual({ ok: true, orderId: id, exp: now + LTV_TOKEN_TTL_SEC });
  expect(verifyLtvToken(tok, luanGiaiTuviSlug(TEXT, 'nam', NAM_XEM), now)).toEqual({ ok: false, error: 'invalid' });
  const [a, exp, sig] = tok.split('.');
  const flip = sig.slice(0, -1) + (sig.slice(-1) === 'A' ? 'B' : 'A');
  expect(verifyLtvToken(`${a}.${exp}.${flip}`, SLUG, now).ok).toBe(false);
  expect(verifyLtvToken(`${a}.${Number(exp) + 3600}.${sig}`, SLUG, now).ok).toBe(false); // gia hạn bằng tay
  expect(verifyLtvToken(`00000000-0000-4000-8000-0000000000bb.${exp}.${sig}`, SLUG, now).ok).toBe(false); // đổi đơn
  expect(verifyLtvToken(tok, SLUG, now + LTV_TOKEN_TTL_SEC + 1)).toEqual({ ok: false, error: 'expired' });
  expect(verifyLtvToken('rác', SLUG, now).ok).toBe(false);
});

test('mã mở lại: thiếu ORDER_LINK_SECRET ⇒ fail-closed (không ký, không nhận)', () => {
  const keep = process.env.ORDER_LINK_SECRET;
  const tok = signLtvToken('00000000-0000-4000-8000-0000000000aa', SLUG);
  try {
    process.env.ORDER_LINK_SECRET = '';
    expect(verifyLtvToken(tok, SLUG)).toEqual({ ok: false, error: 'config' });
    expect(() => signLtvToken('00000000-0000-4000-8000-0000000000aa', SLUG)).toThrow();
    process.env.ORDER_LINK_SECRET = 'ngan-qua';
    expect(verifyLtvToken(tok, SLUG).ok).toBe(false);
  } finally {
    process.env.ORDER_LINK_SECRET = keep;
  }
});

// ── Tạo đơn ───────────────────────────────────────────────────────
test('giá tròn app_config[luan_giai_tuvi.price_usd] THẮNG giá quy từ Lượng; khoá sai ⇒ lùi về phép quy', async () => {
  expect(usdFromConfig(9)).toBe('9.00');
  expect(usdFromConfig('12.5')).toBe('12.50');
  for (const bad of [null, '', 0, -1, 'abc', 5000]) expect(usdFromConfig(bad)).toBeNull();
  net.priceUsd = 9;
  expect(await (await ORDER_GET(new NextRequest('http://localhost/api/luan-giai-tuvi/order'))).json()).toMatchObject({ enabled: true, priceUsd: '9.00' });
  const fresh = await createOrder({ expectedPriceUsd: '9.00' });
  expect(fresh.status).toBe(200);
  expect(net.db.ltv_orders[0].amount_usd).toBe('9.00');
  expect((await createOrder({ expectedPriceUsd: PRICE })).status).toBe(409); // giá quy cũ ⇒ báo giá mới
});

test('giá USD suy từ tool_pricing × usdPerCredit, làm tròn LÊN cent (cùng phép usdLabel)', async () => {
  expect(usdFromCredits(190, 39 / 800)).toBe(PRICE);
  expect(usdFromCredits(0, 0.05)).toBeNull();
  const res = await ORDER_GET(new NextRequest('http://localhost/api/luan-giai-tuvi/order'));
  expect(await res.json()).toMatchObject({ enabled: true, priceUsd: PRICE });
  net.flag = null; // thiếu khoá = TẮT
  expect(await (await ORDER_GET(new NextRequest('http://localhost/api/luan-giai-tuvi/order'))).json()).toMatchObject({ enabled: false, priceUsd: null });
});

test('tạo đơn: server tự quyết giá, slug ràng lá số, email chuẩn hoá, custom_id đánh dấu đơn Luận Giải', async () => {
  const res = await createOrder({ amountUsd: '0.01', price: 0.01 }); // client khai giá ⇒ bị bỏ qua
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
  const d = await res.json();
  expect(d.approvalUrl).toContain('paypal.com');
  expect(d.priceUsd).toBe(PRICE);
  const row = net.db.ltv_orders[0];
  expect(row).toMatchObject({ slug: SLUG, email: 'khach@example.com', amount_usd: PRICE, status: 'created', currency: 'USD' });
  expect(row.slug.startsWith('luan-giai-tuvi-')).toBe(true);
  expect(row.payload.laSoText).toBe(TEXT);
  const unit = net.ppCreates[0].purchase_units[0];
  expect(unit.amount).toEqual({ currency_code: 'USD', value: PRICE });
  expect(unit.reference_id).toBe(SLUG);
  expect(unit.custom_id).toBe(`ltv|${row.id}`);
  expect(row.paypal_order_id).toBeTruthy();
});

test('tạo đơn: chặn công tắc tắt, slug lệch, email sai, thiếu đồng ý, giá cũ, lá số không dựng được', async () => {
  net.flag = 'off';
  expect((await createOrder()).status).toBe(403);
  net.flag = 'on';
  expect((await createOrder({ slug: luanGiaiTuviSlug('lá số khác', G, NAM_XEM) })).status).toBe(400);
  expect((await createOrder({ slug: 'topup-50' })).status).toBe(400);
  expect((await createOrder({ email: 'khong-phai-email' })).status).toBe(400);
  expect((await createOrder({ email: 'a*b@example.com' })).status).toBe(400);
  expect((await createOrder({ consent: 'yes' })).status).toBe(400);
  const stale = await createOrder({ expectedPriceUsd: '5.00' });
  expect(stale.status).toBe(409);
  expect((await stale.json()).priceUsd).toBe(PRICE);
  const bad = 'lá số hỏng không khớp';
  expect((await createOrder({ laSoText: bad, slug: luanGiaiTuviSlug(bad, G, NAM_XEM) })).status).toBe(400);
  // Không dòng đơn, không đơn PayPal nào được tạo ở mọi nhánh chặn.
  expect(net.db.ltv_orders).toHaveLength(0);
  expect(net.ppCreates).toHaveLength(0);
});

test('tạo đơn: thiếu ORDER_LINK_SECRET ⇒ không bán (503), không tạo gì', async () => {
  const keep = process.env.ORDER_LINK_SECRET;
  process.env.ORDER_LINK_SECRET = '';
  try {
    expect((await createOrder()).status).toBe(503);
    expect(net.ppCreates).toHaveLength(0);
  } finally {
    process.env.ORDER_LINK_SECRET = keep;
  }
});

// ── Cửa chốt ──────────────────────────────────────────────────────
test('chốt gọi HAI lần cùng capture ⇒ MỘT lần chốt, lần sau "already"; capture khác ⇒ conflict', async () => {
  const { orderId } = await createdAndApproved();
  const cap = { id: 'CAP-X', status: 'COMPLETED', amount: { currency_code: 'USD', value: PRICE } };
  const a = await settleLtvOrder({ orderId, capture: cap, origin: 'browser' });
  const b = await settleLtvOrder({ orderId, capture: cap, origin: 'webhook' });
  expect(a.ok && a.state).toBe('settled');
  expect(b.ok && b.state).toBe('already');
  expect(net.claims).toBe(1);
  const c = await settleLtvOrder({ orderId, capture: { ...cap, id: 'CAP-Y' }, origin: 'webhook' });
  expect(c).toEqual({ ok: false, code: 'conflict' });
  expect(net.claims).toBe(1);
  expect(net.db.ltv_orders[0]).toMatchObject({ status: 'paid', paypal_capture_id: 'CAP-X' });
});

test('giao hàng gọi lại ⇒ đúng MỘT thư xác nhận (mutex email_log theo id đơn), có link mở lại + PDF', async () => {
  const { orderId } = await createdAndApproved();
  const cap = { id: 'CAP-M', status: 'COMPLETED', amount: { currency_code: 'USD', value: PRICE } };
  const out = await settleLtvOrder({ orderId, capture: cap, origin: 'browser' });
  if (!out.ok) throw new Error('chưa chốt');
  expect(await deliverLtvOrder(out.order)).toBe('sent');
  expect(await deliverLtvOrder(out.order)).toBe('duplicate');
  expect(net.mails).toHaveLength(1);
  expect(net.mails[0].to).toBe('khach@example.com');
  expect(net.mails[0].html).toContain('/app/luan-giai-tuvi?order=');
  expect(net.mails[0].attachments).toHaveLength(1);
});

test('lệch số tiền ⇒ amount_mismatch, không cấp mã', async () => {
  const { orderId } = await createdAndApproved();
  const out = await settleLtvOrder({ orderId, capture: { id: 'CAP-L', status: 'COMPLETED', amount: { currency_code: 'USD', value: '0.01' } }, origin: 'webhook' });
  expect(out).toEqual({ ok: false, code: 'amount_mismatch' });
  expect(net.db.ltv_orders[0].status).toBe('amount_mismatch');
  const notDone = await settleLtvOrder({ orderId, capture: { id: 'CAP-P', status: 'PENDING', amount: { currency_code: 'USD', value: PRICE } }, origin: 'webhook' });
  expect(notDone.ok).toBe(false);
});

test('ĐUA: trình duyệt capture và webhook APPROVED + COMPLETED cùng lúc ⇒ đúng một lượt chốt, một thư', async () => {
  const { orderId, ppId } = await createdAndApproved();
  const row = () => net.db.ltv_orders.find((r) => r.id === orderId)!;
  const [browser, hookApproved] = await Promise.all([
    capture(orderId, ppId),
    webhook({ event_type: 'CHECKOUT.ORDER.APPROVED', resource: { id: ppId, purchase_units: [{ custom_id: `ltv|${orderId}` }] } }),
  ]);
  expect(browser.status).toBe(200);
  expect(hookApproved.status).toBe(200);
  const b = await browser.json();
  expect(b.status).toBe('paid');
  expect(browser.headers.get('set-cookie')).toContain('ltv_access=');
  // Webhook CAPTURE.COMPLETED tới sau cùng: vẫn chỉ là "already".
  const cap = net.pp.get(ppId)!.capture!;
  const late = await webhook({
    event_type: 'PAYMENT.CAPTURE.COMPLETED',
    resource: { ...cap, supplementary_data: { related_ids: { order_id: ppId } } },
  });
  expect(late.status).toBe(200);
  expect((await late.json()).state).toBe('already');
  expect(net.claims).toBe(1);
  expect(row()).toMatchObject({ status: 'paid', paypal_capture_id: cap.id });
  // Chỉ MỘT lệnh capture PayPal thu tiền thành công (bên chậm nhận ORDER_ALREADY_CAPTURED rồi đọc lại).
  expect(net.calls.filter((c) => c === `POST /v2/checkout/orders/${ppId}/capture`).length).toBeGreaterThanOrEqual(1);
  await tick();
  expect(net.mails).toHaveLength(1);
  // Mã trả cho trình duyệt mở được đúng lá số.
  expect(await ltvOrderGrantsSlug(b.accessToken, SLUG)).toBe(true);
});

test('capture: không tin cặp id client ghép (đơn PayPal của dòng khác ⇒ 404)', async () => {
  const one = await createdAndApproved();
  const two = await createdAndApproved();
  expect((await capture(one.orderId, two.ppId)).status).toBe(404);
  expect(net.claims).toBe(0);
});

// ── Quyền mở + hoàn tiền ──────────────────────────────────────────
test('không có quyền ⇒ không rời server chữ của chương khoá; mã đúng ⇒ đủ 23 chương', async () => {
  const { orderId, ppId } = await createdAndApproved();
  const tok = (await (await capture(orderId, ppId)).json()).accessToken as string;
  const body = { slug: SLUG, laSoText: TEXT, gioiTinh: G, namXem: NAM_XEM, birth: BIRTH };

  const anon = await lgt(body);
  expect(anon.status).toBe(401);
  expect(JSON.stringify(await anon.json())).not.toContain('markdown');

  // Mã của lá số này đem sang lá số khác: không mở.
  const other = 'lá số khác hẳn';
  const cross = await lgt({ ...body, laSoText: other, slug: luanGiaiTuviSlug(other, G, NAM_XEM), orderToken: tok });
  expect(cross.status).toBe(401);
  expect(JSON.stringify(await cross.json())).not.toContain('markdown');

  // Mã giả: không mở.
  const forged = tok.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'));
  expect((await lgt({ ...body, orderToken: forged })).status).toBe(401);

  // Bản xem thử: chỉ chương 1 có chữ.
  const pv = await (await lgt({ ...body, preview: true })).json();
  expect(pv.chapters.map((c: { n: number }) => c.n)).toEqual([1]);
  expect(JSON.stringify(pv.locked)).not.toContain('markdown');

  const full = await lgt({ ...body, orderToken: tok });
  expect(full.status).toBe(200);
  expect((await full.json()).chapters).toHaveLength(23);

  // Cookie HttpOnly đặt lúc chốt cũng mở được (không cần body.orderToken).
  const viaCookie = await lgt(body, { cookie: `ltv_access=${tok}` });
  expect(viaCookie.status).toBe(200);
});

test('PAYMENT.CAPTURE.REFUNDED ⇒ thu hồi: mã cũ không mở được nữa, link mở lại báo đã hoàn', async () => {
  const { orderId, ppId } = await createdAndApproved();
  const tok = (await (await capture(orderId, ppId)).json()).accessToken as string;
  expect(await ltvOrderGrantsSlug(tok, SLUG)).toBe(true);
  const capId = net.pp.get(ppId)!.capture!.id;
  const res = await webhook({
    event_type: 'PAYMENT.CAPTURE.REFUNDED',
    resource: { id: 'REF-1', custom_id: `ltv|${orderId}`, links: [{ rel: 'up', href: `https://api.paypal.com/v2/payments/captures/${capId}` }] },
  });
  expect(res.status).toBe(200);
  expect((await res.json()).revoked).toBe(true);
  expect(net.db.ltv_orders[0].status).toBe('refunded');
  expect(await ltvOrderGrantsSlug(tok, SLUG)).toBe(false);
  const body = { slug: SLUG, laSoText: TEXT, gioiTinh: G, namXem: NAM_XEM, birth: BIRTH, orderToken: tok };
  expect((await lgt(body)).status).toBe(401);
  const reopen = await ORDER_GET(new NextRequest(`http://localhost/api/luan-giai-tuvi/order?token=${encodeURIComponent(tok)}`));
  expect(reopen.status).toBe(403);
  // Capture về sau của đơn đã hoàn không mở lại được.
  const again = await settleLtvOrder({ orderId, capture: { id: capId, status: 'COMPLETED', amount: { currency_code: 'USD', value: PRICE } }, origin: 'webhook' });
  expect(again).toEqual({ ok: false, code: 'refunded' });
});

test('webhook: đơn nạp Lượng (custom_id topup-…) không chạm bảng ltv_orders', async () => {
  const res = await webhook({
    event_type: 'PAYMENT.CAPTURE.REFUNDED',
    resource: { id: 'REF-2', custom_id: 'topup-50|u1', links: [{ rel: 'up', href: 'https://api.paypal.com/v2/payments/captures/CAP-T' }] },
  });
  expect(res.status).toBe(200);
  expect((await res.json()).message).toBe('ignored');
  expect(net.calls.some((c) => c.includes('ltv_orders'))).toBe(false);
});

test('link mở lại: GET ?token= trả form của đơn đã trả để trang dựng lại lá số', async () => {
  const { orderId, ppId } = await createdAndApproved();
  const tok = (await (await capture(orderId, ppId)).json()).accessToken as string;
  const res = await ORDER_GET(new NextRequest(`http://localhost/api/luan-giai-tuvi/order?token=${encodeURIComponent(tok)}`));
  expect(res.status).toBe(200);
  const d = await res.json();
  expect(d).toMatchObject({ slug: SLUG, namXem: NAM_XEM, gioiTinh: G });
  expect(d.form).toMatchObject({ ngay: 15, thang: 3, nam: 1990 });
  expect(JSON.stringify(d)).not.toContain('khach@example.com'); // không lộ email qua link
});

// ── Gửi lại link ──────────────────────────────────────────────────
test('gửi lại link: chỉ đơn ĐÃ TRẢ của đúng email; quá 3 lần/giờ ⇒ chặn', async () => {
  const { orderId, ppId } = await createdAndApproved();
  await capture(orderId, ppId);
  await createdAndApproved(); // đơn thứ hai: chưa trả ⇒ không được gửi
  const first = await ltvOrdersForResend({ email: ' KHACH@example.com ', ip: '1.2.3.4' });
  expect(first.limited).toBe(false);
  if (!first.limited) expect(first.orders.map((o) => o.id)).toEqual([orderId]);
  const none = await ltvOrdersForResend({ email: 'nguoi-la@example.com', ip: '1.2.3.4' });
  expect(none.limited === false && none.orders.length).toBe(0);
  for (let i = 1; i < RESEND_PER_EMAIL_PER_HOUR; i++) await ltvOrdersForResend({ email: 'khach@example.com', ip: `9.9.9.${i}` });
  expect((await ltvOrdersForResend({ email: 'khach@example.com', ip: '8.8.8.8' })).limited).toBe(true);
  // Email/IP chỉ nằm trong log dạng băm.
  expect(JSON.stringify(net.db.ltv_resend_log)).not.toContain('khach@example.com');
  expect(JSON.stringify(net.db.ltv_resend_log)).not.toContain('1.2.3.4');
});
