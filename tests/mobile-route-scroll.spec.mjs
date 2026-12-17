import { test, expect } from '@playwright/test';

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

async function expectPageTop(page) {
  await expect(page.locator('.main-layout > .main-content')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
  // A short, empty or loading page must not expose the footer before its content.
  await expect.poll(() => page.locator('.main-layout > footer').evaluate(
    footer => footer.getBoundingClientRect().top - window.innerHeight
  )).toBeGreaterThanOrEqual(-2);
}

async function scrollToFooter(page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('dk_cookie_consent', JSON.stringify({ necessary: true, analytics: false }));
  });
});

test('mobile bottom tabs open the new content instead of retaining the footer', async ({ page }) => {
  await page.goto('/estimate/request');
  await expect(page.locator('.est-header')).toBeInViewport();
  await expectPageTop(page);
  const nav = page.getByRole('navigation', { name: '하단 네비게이션' });

  await scrollToFooter(page);
  // Simulate a legacy offset left by a visit to a product detail.
  await page.evaluate(() => sessionStorage.setItem('materialsScrollY', '99999'));
  await nav.getByRole('link', { name: '자재찾기' }).click();
  await expect(page).toHaveURL(/\/materials$/);
  await expectPageTop(page);
  await expect(page.locator('.materials-search-input-wrapper')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('materialsScrollY'))).toBeNull();

  // Repeat a tab on its own route: it should also return to the top.
  await scrollToFooter(page);
  await nav.getByRole('link', { name: '자재찾기' }).click();
  await expectPageTop(page);

  await scrollToFooter(page);
  await nav.getByRole('button', { name: '견적문의' }).click();
  await expect(page).toHaveURL(/\/estimate\/request$/);
  await expectPageTop(page);
  await expect(page.locator('.est-header')).toBeInViewport();

  await scrollToFooter(page);
  await nav.getByRole('link', { name: '장바구니' }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expectPageTop(page);

  await scrollToFooter(page);
  await nav.getByRole('link', { name: '홈' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expectPageTop(page);
});

test('lazy page navigation and mobile history back start at the top', async ({ page }) => {
  await page.goto('/estimate/request');
  await expectPageTop(page);
  await scrollToFooter(page);
  await page.locator('.footer a[href="/privacy"]').click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expectPageTop(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/estimate\/request$/);
  await expectPageTop(page);
  await expect(page.locator('.est-header')).toBeInViewport();
});
