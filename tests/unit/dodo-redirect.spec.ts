// Dodo BẬT ⇒ /topup.html và /app/nap-luong chuyển về trang mua bản luận; Dodo TẮT ⇒ đi tiếp như cũ. Thuần Node, không mạng.
import { test, expect } from '@playwright/test';
import { NextRequest } from 'next/server';
import { maybeTopupRedirect, topupRedirectTarget, READING_LANDING } from '@/lib/billing/dodo-redirect';
import { readFileSync } from 'fs';

const req = (path: string) => new NextRequest('https://www.tuviminhbao.com' + path);
const on = async () => true;
const off = async () => false;

test.describe('đích chuyển hướng (thuần)', () => {
  test('ba đường nạp → trang mua bản luận, giữ tiền tố ngôn ngữ (trừ vi)', () => {
    for (const p of ['/topup.html', '/topup', '/app/nap-luong', '/topup/', '/app/nap-luong/']) expect(topupRedirectTarget(p)).toBe(READING_LANDING);
    for (const loc of ['en', 'ja', 'ko', 'zh-tw', 'zh-cn']) {
      expect(topupRedirectTarget(`/${loc}/topup.html`)).toBe(`/${loc}${READING_LANDING}`);
      expect(topupRedirectTarget(`/${loc}/app/nap-luong`)).toBe(`/${loc}${READING_LANDING}`);
    }
  });
  test('đường khác KHÔNG bị đụng (kể cả giống tên)', () => {
    for (const p of ['/', '/app/luan-giai-tuvi', '/payment-success.html', '/topup-guide', '/app/nap-luong-x', '/xtopup.html', '/ja/payment-success.html', '/vi/topup.html'])
      expect(topupRedirectTarget(p)).toBeNull();
  });
  test('trang mua bản luận là đích CTA trang chủ (không lệch)', () => {
    expect(readFileSync('public/index-sample-v3.html', 'utf8')).toContain(`href="${READING_LANDING}"`);
  });
});

test.describe('theo công tắc Dodo', () => {
  test('Dodo BẬT ⇒ 307 về trang mua, bỏ query, không cache', async () => {
    const r = await maybeTopupRedirect(req('/topup.html?shellTab=1&x=1'), on);
    expect(r?.status).toBe(307);
    expect(new URL(r!.headers.get('location')!).pathname + new URL(r!.headers.get('location')!).search).toBe(READING_LANDING);
    expect(r!.headers.get('cache-control')).toBe('no-store');
    const j = await maybeTopupRedirect(req('/ja/app/nap-luong'), on);
    expect(new URL(j!.headers.get('location')!).pathname).toBe('/ja' + READING_LANDING);
  });
  test('Dodo TẮT ⇒ không chuyển (topup.html như cũ)', async () => {
    for (const p of ['/topup.html', '/topup', '/app/nap-luong', '/ja/topup.html']) expect(await maybeTopupRedirect(req(p), off)).toBeNull();
  });
  test('đọc cờ LỖI ⇒ không chuyển (fail-open, đường lùi không được hỏng)', async () => {
    const err = console.error;
    console.error = () => {};
    try {
      expect(await maybeTopupRedirect(req('/topup.html'), async () => { throw new Error('boom'); })).toBeNull();
    } finally { console.error = err; }
  });
  test('đường không phải nạp: KHÔNG gọi đọc cờ (không thêm tải DB cho mọi request)', async () => {
    let calls = 0;
    expect(await maybeTopupRedirect(req('/app/luan-giai-tuvi'), async () => { calls++; return true; })).toBeNull();
    expect(calls).toBe(0);
  });
});

test.describe('hợp đồng nối dây', () => {
  test('proxy gọi maybeTopupRedirect với dodoEnabled (cùng cổng với /api/dodo)', () => {
    const src = readFileSync('proxy.ts', 'utf8');
    expect(src).toContain('maybeTopupRedirect(req, dodoEnabled)');
    expect(src).toMatch(/export async function proxy/);
  });
  test('/api/storefront báo cờ dodo, đọc hụt ⇒ false', () => {
    const src = readFileSync('app/api/storefront/route.ts', 'utf8');
    expect(src).toContain('dodoEnabled().catch(() => false)');
    expect(src).toMatch(/\{ \.\.\.s, dodo \}/);
  });
  test('storefront.js: chữ nạp chỉ đổi khi SF.dodo; sweep không chứa số tiền', () => {
    const src = readFileSync('public/storefront.js', 'utf8');
    expect(src).toContain('if (SF.dodo) sweepDodo();');
    expect(src).toContain("classList.toggle('sf-dodo'");
    expect(src).toContain('html.sf-dodo .sf-credit-row');
    expect(src).not.toMatch(/\$\s?\d/); // không chép giá
  });
});
