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
  const reveal = page.locator('.scroll-reveal-menu');
  await expect(page.getByRole('navigation', { name: '주요 메뉴' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeGreaterThan(200);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await expect(reveal).toHaveCSS('opacity', '1');
  await reveal.getByRole('link', { name: '빠른 견적 신청' }).click();
  await expect(page).toHaveURL(/\/estimate\/request$/);
  await expect(page.locator('.est-header')).toBeInViewport();
  await expect(page.locator('#quote-name')).toBeInViewport();
  await expectPageTop(page);

  await page.evaluate(() => sessionStorage.setItem('materialsScrollY', '99999'));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await expect(reveal).toHaveCSS('opacity', '1');
  await reveal.getByRole('link', { name: '자재찾기' }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expectPageTop(page);
  await expect(page.locator('.materials-search-input-wrapper')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('materialsScrollY'))).toBeNull();
});
