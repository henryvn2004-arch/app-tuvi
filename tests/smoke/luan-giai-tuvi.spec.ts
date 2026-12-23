import { test, expect, type Page } from '@playwright/test';

// Trang bán chính `/app/luan-giai-tuvi`: khách chưa mua phải thấy lá số + chương 1 đọc được, chương 2-23 bị mờ,
// thẻ mở khoá có giá. Không bấm mua: mỗi lần bấm là một tài khoản khách thật trong auth.users (cron 6h chạy bài này).
// `/api/luan-giai-tuvi/preview` ghép bằng luật, không gọi LLM ⇒ chạy bao nhiêu lần cũng không tốn tiền.
async function moLaSo(page: Page) {
  // Dữ liệu giả, đi đúng đường chuyển ngày sinh từ trang đích sang.
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'app_pending_birth',
      JSON.stringify({ fd: { hoten: 'Smoke Test', gioitinh: 'nam', ngay: 4, thang: 3, nam: 1990, gioHour: 19, gioPhut: 17, gioIdx: 10 } }),
    ),
  );
  const resp = await page.goto('/app/luan-giai-tuvi');
  expect(resp?.status(), 'status').toBeLessThan(400);
  await page.locator('#btnGo').click();
  await expect(page.locator('#pdfvCard')).toBeVisible({ timeout: 30_000 });
}

test('luận giải tử vi: chương 1 đọc được, chương 2-23 mờ, thẻ mở khoá có giá @smoke', async ({ page }, info) => {
  await moLaSo(page);
  await expect(page.locator('.pdfv-page')).toHaveCount(18);
  await expect(page.locator('.rp-chapter')).toHaveCount(23);
  await expect(page.locator('#btnUnlock')).toContainText('$');

  const blur = (sel: string) => page.locator(sel).evaluate((el) => getComputedStyle(el).filter);
  expect(await blur('#lgt-ch-1')).toBe('none');
  expect(await blur('#lgt-ch-2')).toMatch(/^blur\([\d.]+px\)$/);
  expect(parseFloat((await blur('#lgt-ch-2')).slice(5))).toBeGreaterThanOrEqual(8);

  for (const [ten, so] of [['bia', 1], ['chuong-1', 2], ['khoa', 7]] as const) {
    await page.locator(`[data-page="${so}"]`).evaluate((el) => el.scrollIntoView());
    await page.waitForTimeout(500);
    await info.attach(ten, { body: await page.screenshot(), contentType: 'image/png' });
  }
});
