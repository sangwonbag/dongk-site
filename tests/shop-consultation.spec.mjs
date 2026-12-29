import { test, expect } from '@playwright/test';

const tile = '/materials/데코타일-kcc-kcc_square-ts5548p';
const sheet = '/materials/장판-lx하우시스-뉴청맥-cm21882';
const sold = '/materials/데코타일-kcc-kcc_wood-tw-5102g';
const kakao = 'https://pf.kakao.com/_hbxfPX/chat';
const phone = 'tel:02-487-9775';

test.use({ serviceWorkers: 'block' });
test.describe.configure({ mode: 'parallel' });

test.beforeEach(async ({ page, baseURL }) => {
  const local = new URL(baseURL);
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(local.hostname);
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === local.origin && req.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.fallback();
    if (url.pathname.startsWith('/rest/v1/') && req.method() === 'GET') return route.fulfill({ json: [] });
    return route.abort();
  });
  const consent = page.getByRole('button', { name: '필수 항목만 수락', exact: true });
  await page.addLocatorHandler(consent, () => consent.click());
});

async function checkConsult(page) {
  await expect(page.locator('.dk-consult-phone')).toHaveAttribute('href', phone);
  await expect(page.locator('.dk-consult-kakao')).toHaveAttribute('href', kakao);
  await expect(page.locator('.dk-consult-kakao')).toHaveAttribute('target', '_blank');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function checkQuote(page, code, quantity, work) {
  await expect(page).toHaveURL(/\/estimate\/request$/);
  await expect(page.locator('#quote-work')).toHaveValue(work);
  await expect(page.locator('.est-inquiry-item-card')).toHaveCount(1);
  await expect(page.locator('.est-inquiry-item-card')).toContainText(code);
  await expect(page.getByLabel('수량 입력', { exact: true })).toHaveValue(String(quantity));
  await checkConsult(page);
}

test('home has four working destinations without an installation prompt', async ({page}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  const links = page.locator('.home-service-grid a');
  await expect(links).toHaveCount(4);
  expect(await links.evaluateAll(nodes => nodes.map(a => a.getAttribute('href')))).toEqual(['/materials', '/estimate/request', phone, kakao]);
  await expect(page.locator('#dk-home-guide[open]')).toHaveCount(0);
  await page.locator('.footer-install').click();
  await expect(page.locator('#dk-home-guide[open]')).toBeVisible();
  await page.getByRole('button', {name:'닫기', exact:true}).first().click();
});

for (const width of [320, 390, 1366]) {
  test('guest can add two boxes and request a quote at ' + width, async ({page}) => {
    await page.setViewportSize({width, height:800});
    await page.goto('/materials');
    const card = page.locator('.materials-grid .material-card').first();
    await card.locator('.card-qty-stepper button').last().click();
    await expect(card.locator('.card-qty-total')).toContainText('59,400원');
    await card.locator('.btn-cart-add').click();
    await expect(page.locator('.auth-modal-overlay')).toHaveCount(0);
    await expect(page.locator(width < 768 ? '.mobile-cart-badge' : '.estimate-badge').first()).toHaveText('1');
    await page.locator('.estimate-toast .btn-primary').click();
    await expect(page.locator('.cart-item-card')).toHaveCount(1);
    await expect(page.locator('.summary-row-total')).toContainText('59,400원');
    await checkConsult(page);
    await page.locator('.cart-item-card .qty-btn').last().click();
    await expect(page.locator('.summary-row-total')).toContainText('89,100원');
    await page.locator(width === 390 ? '.mobile-bottom-nav [aria-label="견적문의"]' : '.btn-proceed-estimate').click();
    await checkQuote(page,/TS\s*5502P/,3,'자재만 구매');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('estimateCart_guest'))[0].quantity)).toBe(3);
  });
}

test('direct purchase retains selected SKU and quantity, login only opens on demand', async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await page.goto(tile);
  const input = page.getByLabel('선택 수량', {exact:true});
  await input.fill('1.5');
  await expect(page.locator('.mobile-cta-main-btn.btn-buy')).toBeDisabled();
  await input.fill('2');
  await expect(page.locator('.mobile-cta-summary-row')).toContainText('59,400원');
  await page.locator('.mobile-cta-main-btn.btn-buy').click();
  await expect(page.locator('.checkout-entry-selection')).toContainText('59,400원');
  await checkConsult(page);
  await expect(page.locator('.auth-modal-overlay')).toHaveCount(0);
  await page.locator('.checkout-entry > .btn-primary').click();
  await expect(page.locator('.auth-modal-card')).toBeVisible();
  await page.locator('.auth-modal-close').click();
  await page.locator('.checkout-entry > .btn-secondary').click();
  await checkQuote(page,/TS\s*5548P/,2,'자재만 구매');
});

test('scroll menu keeps selected product without importing unrelated cart lines', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('estimateCart_guest',JSON.stringify([{id:'other',quantity:5}])));
  await page.setViewportSize({width:1366,height:800});
  await page.goto(tile);
  await page.getByLabel('선택 수량',{exact:true}).fill('4');
  await page.locator('.showroom-main-actions').scrollIntoViewIfNeeded();
  await expect(page.locator('.right-float-desktop')).toHaveCount(0);
  await page.locator('.scroll-reveal-menu.is-visible .scroll-reveal-menu-cta').click();
  await checkQuote(page,/TS\s*5548P/,4,'자재만 구매');
});

test('order verification is still required for a signed-in customer without approval', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('dk_auth_user', JSON.stringify({id:'test-user',username:'demo',role:'user',isLoggedIn:true}));
  });
  await page.route('**/rpc/dk_business_order_status',r=>r.fulfill({json:{mode:'upload',status:'pending'}}));
  await page.goto(tile);
  await page.locator('.showroom-main-actions .btn-main-buy').click();
  await expect(page.locator('.checkout-items-total')).toContainText('29,700원');
  await expect(page.locator('.btn-order-submit').first()).toBeDisabled();
  await expect(page.locator('#checkout-business')).toBeVisible();
  await checkConsult(page);
  await page.locator('.checkout-quote-fallback').click();
  await checkQuote(page,/TS\s*5548P/,1,'자재만 구매');
});

test('sold out product offers restock inquiry and no buy button', async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto(sold);
  await expect(page.locator('.mobile-cta-main-row')).toContainText('재입고');
  await expect(page.locator('.btn-main-cart, .btn-main-buy')).toHaveCount(0);
  await page.locator('.mobile-cta-main-btn').click();
  await checkQuote(page,/TW\s*5102G/,1,'자재만 구매');
  await expect(page.locator('#quote-memo')).toHaveValue(/재입고/);
});

for (const work of ['시공','자재만 구매']) {
  test('non-orderable sheet keeps meters and consultation intent: '+work, async ({page}) => {
    await page.setViewportSize({width:375,height:812});
    await page.goto(sheet);
    await expect(page.locator('.mobile-cta-summary-row')).toContainText('상담 후 금액 안내');
    await page.getByLabel('선택 수량',{exact:true}).fill('2.5');
    await page.locator(work==='시공'?'.mobile-cta-sub-row button':'.mobile-cta-main-row button').click();
    await checkQuote(page,'CM21882',2.5,work);
    await expect(page.locator('.qty-unit-txt')).toHaveText('m');
  });
}

test('copy for chat includes selection only, with a manual fallback if clipboard is unavailable', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {value: {
    writeText: async text => { window.copiedForTest = text; }
  }}));
  await page.goto(tile);
  await page.getByLabel('선택 수량',{exact:true}).fill('3');
  await page.locator('.detail-price-inquiry').click();
  await page.locator('#quote-name').fill('개인정보테스트');
  await page.locator('#quote-region').fill('현장주소테스트');
  await page.locator('.dk-consult-copy').click();
  await expect(page.getByRole('status').filter({hasText:'복사했어요'})).toBeVisible();
  const text = await page.evaluate(() => window.copiedForTest);
  expect(text).toMatch(/TS\s*5548P.*3BOX/);
  expect(text).not.toMatch(/테스트|29,700|29700|89100|원/);
  await page.evaluate(() => { navigator.clipboard.writeText=async()=>{throw new Error('denied')}; });
  await page.locator('.dk-consult-copy').click();
  await expect(page.getByLabel('복사할 자재 정보')).toHaveValue(text);
});

for (const pending of [false, true]) {
  test('approved member checkout respects uncertain previous order: '+pending, async ({page}) => {
    await page.addInitScript(pending => {
      localStorage.setItem('dk_auth_user', JSON.stringify({id:'test-user',username:'demo',role:'user',isLoggedIn:true}));
      if(pending) sessionStorage.setItem('dk:checkout:pending-request:v1',JSON.stringify({userId:'test-user'}));
    }, pending);
    await page.route('**/rpc/dk_business_order_status',r=>r.fulfill({json:{mode:'upload',status:'approved'}}));
    await page.goto(tile);
    await page.locator('.showroom-main-actions .btn-main-buy').click();
    await expect(page.locator('#checkout-business')).toHaveClass(/dk-verified/);
    const submit=page.locator('.btn-order-submit');
    await expect(submit).toContainText('29,700원');
    if(pending) {
      await expect(submit).toBeDisabled();
      await expect(page.getByText('이전 주문의 접수 여부 확인이 필요합니다.')).toBeVisible();
    } else {
      await expect(submit).toBeEnabled();
    }
  });
}

for (const succeed of [true,false]) {
  test('inquiry RPC receives one price-free selection and handles '+(succeed?'success':'error'), async ({page}) => {
    const requests = [];
    await page.route('**/rpc/dk_submit_quote_request',async route=>{
      requests.push(route.request().postDataJSON());
      await route.fulfill(succeed ? {json:{id:'10293847-0000-4000-8000-000000000000'}} : {status:400,json:{code:'TEST',message:'test error'}});
    });
    await page.goto(tile);
    await page.getByLabel('선택 수량',{exact:true}).fill('2');
    await page.locator('.detail-price-inquiry').click();
    await checkQuote(page,/TS\s*5548P/,2,'자재만 구매');
    await page.locator('#quote-name').fill('테스트');
    await page.locator('#quote-phone').fill('010-0000-0000');
    await page.locator('#quote-region').fill('하남시');
    await page.locator('.btn-submit').click();
    await expect(page.locator('.est-errors')).toContainText('동의');
    expect(requests).toHaveLength(0);
    await page.locator('.privacy-consent input').check();
    await page.locator('.quote-quick-form').evaluate(form=>{form.requestSubmit(); form.requestSubmit();});
    if(succeed) await expect(page.locator('.success-receipt')).toContainText('EST-10293847');
    else {
      await expect(page.locator('.est-errors')).toContainText('저장 중 문제');
      await expect(page.locator('#quote-region')).toHaveValue('하남시');
      await expect(page.locator('.success-receipt')).toHaveCount(0);
    }
    expect(requests).toHaveLength(1);
    const details=requests[0].p_request.request_details;
    expect(details.work_type).toBe('자재만 구매');
    expect(details.selected_items).toHaveLength(1);
    expect(details.selected_items[0]).toMatchObject({code:expect.stringMatching(/TS\s*5548P/),quantity:2,unit:'BOX'});
    expect(details.selected_items[0]).not.toHaveProperty('unit_price');
  });
}
