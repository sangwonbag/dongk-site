import { expect, test } from '@playwright/test';
import { FALLBACK_CASES } from '../src/data/fallbackCases.js';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page, baseURL }) => {
  const local = new URL(baseURL);
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(local.hostname);
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    // Let the storefront use its bundled cases and products. Never submit data.
    if (url.pathname.startsWith('/rest/v1/') && request.method() === 'GET') {
      return route.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.origin === local.origin && request.method() === 'GET' && !url.pathname.startsWith('/api/')) {
      return route.fallback();
    }
    return route.abort();
  });
  const essentialOnly = page.getByRole('button', { name: '필수 항목만 수락', exact: true });
  await page.addLocatorHandler(essentialOnly, () => essentialOnly.click());
});

async function openQuote(page, link, workType, expectedText) {
  await expect(link).toHaveAttribute('href', '/estimate/request');
  await link.click();
  await expect(page).toHaveURL(/\/estimate\/request$/);
  await expect(page.locator('#quote-work')).toHaveValue(workType);
  const memo = page.locator('#quote-memo');
  await expect(memo).toBeVisible();
  await expect(memo).toBeEditable();
  const value = await memo.inputValue();
  for (const text of expectedText) expect(value).toContain(text);
  await expect(page.locator('.quote-empty-selection')).toBeVisible();
  await expect(page.locator('#quote-region')).toHaveValue('');
}

for (const [entry, width] of [['card', 1280], ['lightbox', 360]]) {
  test(`case ${entry} keeps the case and linked SKU without assuming a quantity or address`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const example = FALLBACK_CASES.slice(0, 30).find(item =>
      item.is_published && item.products?.product_code && item.material_summary &&
      !item.material_summary.includes(item.products.product_code) && item.image_urls?.length > 1
    );
    expect(example).toBeDefined();
    await page.goto('/cases');
    const card = page.locator(`#case-card-${example.id}`);
    const title = await card.getByRole('heading').innerText();
    let source = card;
    if (entry === 'lightbox') {
      await card.locator('.case-gallery-item-btn').first().click();
      source = page.getByRole('dialog', { name: '시공사진 크게 보기' });
      await source.getByRole('button', { name: '다음 사진' }).click();
      await expect(source.locator('.case-lightbox-counter')).toContainText('2 /');
    }
    const link = source.getByRole('link', { name: /견적 문의/ });
    await openQuote(page, link, '시공', [title, example.material_summary, example.products.product_code]);
  });
}

test('empty case search keeps the original search in the installation request', async ({ page }) => {
  await page.goto('/cases');
  const query = '시공사례미등록987654';
  await page.getByRole('searchbox', { name: /전체 시공사례/ }).fill(query);
  const link = page.locator('.cases-empty').getByRole('link', { name: /시공 견적 문의/ });
  await openQuote(page, link, '시공', [query]);
});

test('empty material search keeps the query and readable filters without assuming installation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const query = 'DKZZ987654321';
  await page.goto(`/materials?q=${query}&color=gray&pattern=wood`);
  await expect(page.getByRole('heading', { name: '검색 결과가 없습니다' })).toBeVisible();
  const link = page.getByRole('link', { name: '이 검색어로 자재 견적 문의' });
  await openQuote(page, link, '상담 후 결정', [query, '그레이', '우드']);
});
