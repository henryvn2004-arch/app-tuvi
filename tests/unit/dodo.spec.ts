// Dodo Payments — chữ ký webhook, giá do server tính, chống nhận bậy. Thuần Node, không mạng, không khoá thật.
import { test, expect } from '@playwright/test';
import {
  signDodoPayload, verifyDodoWebhook, usdCentsFor, usdLabelFromCents, validSlugFor, ledgerTypeFor,
  safeReturnPath, dodoProductFor, dodoBase,
} from '@/lib/billing/dodo';
import { usdLabel } from '@/lib/billing/packages';
import { readFileSync } from 'fs';

const SECRET = 'whsec_' + Buffer.from('thu-nghiem-khong-phai-khoa-that').toString('base64');
const BODY = JSON.stringify({ type: 'payment.succeeded', data: { payment_id: 'pay_1', total_amount: 1999, currency: 'USD' } });
const NOW = 1_800_000_000_000;
const mk = (over: Record<string, string> = {}, body = BODY, ts = String(NOW / 1000)) => {
  const h = new Headers({
    'webhook-id': 'msg_1',
    'webhook-timestamp': ts,
    'webhook-signature': signDodoPayload(SECRET, 'msg_1', ts, body),
  });
  for (const [k, v] of Object.entries(over)) h.set(k, v);
  return h;
};

test.describe('chữ ký webhook (Standard Webhooks)', () => {
  test('chữ ký đúng qua', () => {
    expect(verifyDodoWebhook(mk(), BODY, SECRET, NOW)).toBe(true);
  });
  test('đổi một byte thân gói ⇒ từ chối', () => {
    expect(verifyDodoWebhook(mk(), BODY.replace('1999', '1'), SECRET, NOW)).toBe(false);
  });
  test('sai secret ⇒ từ chối', () => {
    const other = 'whsec_' + Buffer.from('khoa-khac').toString('base64');
    expect(verifyDodoWebhook(mk(), BODY, other, NOW)).toBe(false);
  });
  test('thiếu secret ⇒ từ chối (fail-closed)', () => {
    expect(verifyDodoWebhook(mk(), BODY, undefined, NOW)).toBe(false);
    expect(verifyDodoWebhook(mk(), BODY, '  ', NOW)).toBe(false);
  });
  test('thiếu header ⇒ từ chối', () => {
    const h = mk();
    h.delete('webhook-signature');
    expect(verifyDodoWebhook(h, BODY, SECRET, NOW)).toBe(false);
  });
  test('lệch giờ > 5 phút ⇒ từ chối (phát lại gói cũ)', () => {
    expect(verifyDodoWebhook(mk(), BODY, SECRET, NOW + 6 * 60_000)).toBe(false);
    expect(verifyDodoWebhook(mk(), BODY, SECRET, NOW + 4 * 60_000)).toBe(true);
  });
  test('nhiều chữ ký cách nhau dấu cách: một cái đúng là đủ', () => {
    const good = signDodoPayload(SECRET, 'msg_1', String(NOW / 1000), BODY);
    const h = mk({ 'webhook-signature': 'v1,AAAA ' + good });
    expect(verifyDodoWebhook(h, BODY, SECRET, NOW)).toBe(true);
  });
  test('phiên bản chữ ký lạ (v2) không được tính', () => {
    const good = signDodoPayload(SECRET, 'msg_1', String(NOW / 1000), BODY).replace('v1,', 'v2,');
    expect(verifyDodoWebhook(mk({ 'webhook-signature': good }), BODY, SECRET, NOW)).toBe(false);
  });
});

test.describe('giá do server tính', () => {
  test('làm tròn LÊN cent, khớp usdLabel của server (và client)', () => {
    for (const [credits, rate] of [[25, 0.019], [150, 0.02375], [7, 0.0189], [60, 0.0475]] as const) {
      const cents = usdCentsFor(credits, rate);
      expect(usdLabelFromCents(cents)).toBe(usdLabel(credits, rate).replace('~', ''));
    }
  });
  test('0 / âm / thiếu tỉ giá ⇒ 0 (route từ chối, không bán)', () => {
    expect(usdCentsFor(0, 0.02)).toBe(0);
    expect(usdCentsFor(-5, 0.02)).toBe(0);
    expect(usdCentsFor(10, null)).toBe(0);
    expect(usdCentsFor(10, NaN)).toBe(0);
  });
  test('route tạo đơn KHÔNG đọc giá từ body client', () => {
    const src = readFileSync('app/api/dodo/route.ts', 'utf8');
    expect(src).not.toMatch(/body\.(amount|price|usd|cents)/i);
    expect(src).toContain('getToolPrice(toolId)');
    expect(src).toContain('usdPerCredit()');
  });
});

test.describe('slug / đường dẫn / sản phẩm', () => {
  test('slug phải bắt đầu bằng đúng tool_id và dài hơn nó', () => {
    expect(validSlugFor('laso', 'laso-ab12cd34-1700000000')).toBe(true);
    expect(validSlugFor('laso', 'laso')).toBe(false);
    expect(validSlugFor('laso', 'tu-binh-xyz')).toBe(false);
    expect(validSlugFor('laso', 'las-o1234')).toBe(false);
    expect(validSlugFor('laso', 'laso-a b')).toBe(false);
    expect(validSlugFor('laso', 'laso-' + 'x'.repeat(300))).toBe(false);
  });
  test('type dòng sổ', () => {
    expect(ledgerTypeFor('chu-trinh-cuoc-doi')).toBe('use_chu_trinh_cuoc_doi');
  });
  test('return path chỉ nhận đường dẫn nội bộ', () => {
    expect(safeReturnPath('/app/luan-giai-tuvi?x=1')).toBe('/app/luan-giai-tuvi?x=1');
    for (const bad of ['https://evil.com', '//evil.com', 'javascript:alert(1)', '/\\evil.com', undefined, 5]) {
      expect(safeReturnPath(bad)).toBe('/');
    }
  });
  test('mã sản phẩm: bản đồ theo tool, rơi về mã chung, không có thì null', () => {
    const keep = { a: process.env.DODO_PAYMENTS_PRODUCT_IDS, b: process.env.DODO_PAYMENTS_READING_PRODUCT_ID };
    try {
      delete process.env.DODO_PAYMENTS_PRODUCT_IDS;
      delete process.env.DODO_PAYMENTS_READING_PRODUCT_ID;
      expect(dodoProductFor('laso')).toBeNull();
      process.env.DODO_PAYMENTS_READING_PRODUCT_ID = 'pdt_chung';
      process.env.DODO_PAYMENTS_PRODUCT_IDS = JSON.stringify({ laso: 'pdt_laso' });
      expect(dodoProductFor('laso')).toBe('pdt_laso');
      expect(dodoProductFor('tu-binh')).toBe('pdt_chung');
    } finally {
      if (keep.a === undefined) delete process.env.DODO_PAYMENTS_PRODUCT_IDS; else process.env.DODO_PAYMENTS_PRODUCT_IDS = keep.a;
      if (keep.b === undefined) delete process.env.DODO_PAYMENTS_READING_PRODUCT_ID; else process.env.DODO_PAYMENTS_READING_PRODUCT_ID = keep.b;
    }
  });
  test('mặc định môi trường test', () => {
    const k = process.env.DODO_PAYMENTS_ENV;
    delete process.env.DODO_PAYMENTS_ENV;
    expect(dodoBase()).toBe('https://test.dodopayments.com');
    process.env.DODO_PAYMENTS_ENV = 'live';
    expect(dodoBase()).toBe('https://live.dodopayments.com');
    if (k === undefined) delete process.env.DODO_PAYMENTS_ENV; else process.env.DODO_PAYMENTS_ENV = k;
  });
});

test.describe('chống trùng (hợp đồng SQL + webhook)', () => {
  const sql = readFileSync('_patches/migration-dodo-reading-orders.sql', 'utf8');
  test('UNIQUE trên dodo_payment_id làm mutex', () => {
    expect(sql).toMatch(/create unique index[^;]*dodo_payment_id/i);
  });
  test('RPC khoá dòng, kiểm tiền/tiền tệ, hai dòng sổ tổng 0, không đụng số dư', () => {
    expect(sql).toMatch(/for update/i);
    expect(sql).toMatch(/upper\(coalesce\(p_currency[^)]*\)\)\s*<>\s*'USD'/i);
    expect(sql).toMatch(/net < o\.usd_cents/i);
    expect(sql).toMatch(/o\.credits, 'dodo_grant'/);
    expect(sql).toMatch(/-o\.credits, o\.tool_type/);
    expect(sql).not.toMatch(/update\s+user_credits/i);
    expect(sql).toMatch(/revoke all on function public\.dodo_settle_reading/i);
    expect(sql).toMatch(/set search_path = public, pg_temp/i);
  });
  test('webhook: chữ ký trước, bỏ sự kiện site khác, lỗi tạm trả 500', () => {
    const src = readFileSync('app/api/dodo-webhook/route.ts', 'utf8');
    expect(src.indexOf('verifyDodoWebhook')).toBeLessThan(src.indexOf('JSON.parse'));
    expect(src).toContain("meta.site !== DODO_SITE_TAG");
    expect(src).toMatch(/status: 500/);
  });
});

test.describe('thuế cộng thêm & thu hai lần (RPC + webhook)', () => {
  const sql = readFileSync('_patches/migration-dodo-reading-orders.sql', 'utf8');
  const hook = readFileSync('app/api/dodo-webhook/route.ts', 'utf8');
  test('RPC so tiền BÁN (total − tax) với giá đã chốt, vẫn nhận total = giá (giá đã gồm thuế)', () => {
    expect(sql).toContain('p_tax_cents');
    expect(sql).toMatch(/net\s*:=\s*coalesce\(p_paid_cents, 0\)\s*-\s*greatest\(coalesce\(p_tax_cents, 0\), 0\)/);
    expect(sql).toMatch(/net < o\.usd_cents and coalesce\(p_paid_cents, 0\) <> o\.usd_cents/);
  });
  test('đơn đã trả mà đến một payment_id KHÁC ⇒ lý do riêng (để webhook log), không chìm trong already_settled', () => {
    expect(sql).toContain("'order_paid_other_payment'");
    expect(sql).toMatch(/o\.dodo_payment_id is not distinct from p_payment_id/);
  });
  test('webhook chuyển data.tax sang RPC; chữ ký hàm khớp ở revoke/grant', () => {
    expect(hook).toMatch(/taxCents:\s*Number\(d\.tax\)/);
    expect(sql.match(/uuid, text, integer, text, text, integer/g)?.length).toBe(2);
  });
});
