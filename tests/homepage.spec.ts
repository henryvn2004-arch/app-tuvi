import { test, expect } from '@playwright/test';

// Trang chủ Đợt 2 (2026-12-16): MỘT sản phẩm — Luận Giải Tử Vi. Form lập lá số ngay trên màn hình đầu,
// gửi GET sang /app/luan-giai-tuvi; không còn lối chat "Hỏi Thầy" (Henry: "ẩn hẳn").
test.describe('Homepage', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('hero + form lập lá số gửi sang /app/luan-giai-tuvi', async ({ page }) => {
    await expect(page.locator('.hero h1').first()).toBeVisible();
    const form = page.locator('form#lap-la-so');
    await expect(form).toBeVisible();
    await expect(form).toHaveAttribute('action', '/app/luan-giai-tuvi');
    await expect(form).toHaveAttribute('method', 'get');
    for (const n of ['ngay', 'thang', 'nam', 'gio', 'phut']) {
      await expect(form.locator(`select[name="${n}"]`)).toBeVisible();
    }
    await expect(form.locator('input[name="ten"]')).toBeVisible();
    await expect(form.locator('input[name="gioitinh"]')).toHaveCount(2);
    await expect(form.locator('button[type="submit"]')).toBeVisible();
  });

  test('form gửi đúng tham số ngày sinh, bỏ trường trống', async ({ page }) => {
    const form = page.locator('form#lap-la-so');
    await form.locator('select[name="ngay"]').selectOption('15');
    await form.locator('select[name="thang"]').selectOption('3');
    await form.locator('select[name="nam"]').selectOption('1990');
    await form.locator('select[name="gio"]').selectOption('8');
    // Chặn điều hướng thật: chỉ cần đọc URL mà form định gửi.
    await page.route('**/app/luan-giai-tuvi**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>ok</title>' }));
    await Promise.all([page.waitForURL(/\/app\/luan-giai-tuvi\?/), form.locator('button[type="submit"]').click()]);
    const u = new URL(page.url());
    expect(u.searchParams.get('ngay')).toBe('15');
    expect(u.searchParams.get('thang')).toBe('3');
    expect(u.searchParams.get('nam')).toBe('1990');
    expect(u.searchParams.get('gio')).toBe('8');
    expect(u.searchParams.has('ten')).toBe(false); // tên trống bị bỏ khỏi URL
  });

  test('CTA thanh nav "Lập lá số" trỏ /app/luan-giai-tuvi', async ({ page }) => {
    await expect(page.locator('a.nav-cta-ld').first()).toHaveAttribute('href', /\/app\/luan-giai-tuvi$/);
  });

  test('ba trụ, mục lục 23 chương, nhóm 15 thầy', async ({ page }) => {
    await expect(page.locator('.pillar')).toHaveCount(3);
    await expect(page.locator('.toc-row')).toHaveCount(4);
    const thay = page.locator('.council-grid a[href^="/app/thay/"]');
    await expect(thay).toHaveCount(15);
  });

  test('không còn lối chat Hỏi Thầy, không "hội đồng"', async ({ page }) => {
    const text = (await page.locator('body').innerText()).normalize('NFC');
    expect(text).not.toMatch(/Hỏi Thầy/i);
    expect(text).not.toMatch(/hội đồng/i);
    await expect(page.locator('a[href^="/app?"], a[href="/app"], a[href*="#chat"], a[href^="/app/tro-chuyen"]')).toHaveCount(0);
  });

  test('khong co JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const critical = errors.filter(e =>
      !e.includes('favicon') && !e.includes('fonts.google') &&
      !e.includes('Sentry') && !e.includes('ERR_BLOCKED')
    );
    expect(critical).toHaveLength(0);
  });
});

test.describe('Trang Công cụ (/cong-cu)', () => {
  test('catalog render', async ({ page }) => {
    await page.goto('/cong-cu');
    await page.waitForLoadState('networkidle');
    // Thứ phải luôn có, bất kể lối xem nào đang bật: lưới công cụ.
    await expect(page.locator('.tool-card').first()).toBeVisible();
  });

  test('thanh tab bộ môn bấm tới được', async ({ page }) => {
    await page.goto('/cong-cu');
    await page.waitForLoadState('networkidle');
    // ⚠️ Bộ E2E này chạy thẳng vào PROD (xem playwright.yml), nên spec phải đúng
    // với CẢ bản đang chạy lẫn bản trong PR — nếu không thì hoặc CI đỏ oan trước
    // khi merge, hoặc xanh giả rồi vỡ ngay sau khi deploy.
    // Bản mới mặc định mở lối "theo nhu cầu" và giấu thanh tab sau nút chuyển;
    // bản cũ không có nút đó và tab hiện sẵn.
    const seg = page.locator('#viewSeg button[data-view="bo-mon"]');
    if (await seg.count()) await seg.click();
    await expect(page.locator('.tab-btn').first()).toBeVisible();
  });
});
