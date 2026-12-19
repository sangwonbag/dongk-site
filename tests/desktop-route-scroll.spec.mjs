import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1363, height: 936 }, isMobile: false, hasTouch: false });

async function expectPageTop(page) {
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('dk_cookie_consent', JSON.stringify({ necessary: true, analytics: false, trafficVersion: 2 }));
  });
});

test('desktop new page opens at the top after navigating from a scrolled samplebook', async ({ page }) => {
  await page.goto('/samplebooks');
  const nav = page.getByRole('navigation', { name: '주요 메뉴' });
  const estimate = nav.getByRole('link', { name: '견적문의' });
  await expect(estimate).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeGreaterThan(200);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await estimate.click();
  await expect(page).toHaveURL(/\/estimate\/request$/);
  await expect(page.locator('.est-header')).toBeInViewport();
  await expectPageTop(page);

  await page.evaluate(() => sessionStorage.setItem('materialsScrollY', '99999'));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await nav.getByRole('link', { name: '자재찾기' }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expectPageTop(page);
  await expect(page.locator('.materials-search-input-wrapper')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('materialsScrollY'))).toBeNull();
});
