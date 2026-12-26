import {test,expect} from '@playwright/test';
const title = '견적 확정 · 고객에게 공개';
const publicStatus = '고객이 마이페이지에서 견적을 확인하고 주문을 진행할 수 있습니다. 결제 시 기존 사업자 확인 기준이 적용됩니다.';
for (const width of [320, 390, 768, 1280]) {
  test('linked account quote, edit and reconfirm at ' + width + 'px', async ({page}) => {
    const prompts = [];
    page.on('dialog', async d => { prompts.push(d.message()); await d.accept(); });
    await page.setViewportSize({width,height:850});
    await page.goto('/tests/admin-qa/');
    const confirm = page.getByRole('button',{name:title});
    await expect(confirm).toBeDisabled();
    await page.getByLabel('단가 (원)',{exact:true}).fill('27000');
    await expect(page.locator('.iq-total dd')).toHaveText('118,800원');
    await expect(confirm).toBeEnabled();
    const dims = await page.evaluate(() => {
      const frame = document.querySelector('.inbox-scroll');
      const cta = document.querySelector('.iq-publication .inbox-btn.primary').getBoundingClientRect();
      return {view:document.documentElement.clientWidth, doc:document.documentElement.scrollWidth,
        scroll:frame.scrollWidth, frame:frame.clientWidth, right:cta.right, height:cta.height};
    });
    expect(dims.doc).toBeLessThanOrEqual(dims.view + 1);
    expect(dims.scroll).toBeLessThanOrEqual(dims.frame + 1);
    expect(dims.right).toBeLessThanOrEqual(width);
    expect(dims.height).toBeGreaterThanOrEqual(44);
    await confirm.click();
    await expect(page.getByText(publicStatus,{exact:true})).toBeVisible();
    expect(prompts[0]).toContain('118,800원');
    await page.getByLabel('수량',{exact:true}).fill('1001');
    await expect(page.getByText(/수정한 견적은 다시 확정해야 합니다/)).toBeVisible();
    await expect(page.locator('.iq-total dd')).toHaveText('29,729,700원');
    await confirm.click();
    await expect(page.getByText('견적 29,729,700원을 저장했습니다.')).toBeVisible();
    expect(prompts[1]).toContain('29,729,700원');
    await page.getByRole('button',{name:'공개 중단 · 임시 저장'}).click();
    await expect(page.getByText(publicStatus)).toHaveCount(0);
    await expect(confirm).toBeVisible();
  });
}
test('unlinked inquiry never claims an online quote',async({page})=>{
  const prompts = [];
  page.on('dialog', async d => { prompts.push(d.message()); await d.accept(); });
  await page.goto('/tests/admin-qa/?case=unlinked');
  await page.getByLabel('단가 (원)',{exact:true}).fill('27000');
  await expect(page.getByRole('button',{name:title})).toHaveCount(0);
  await page.getByRole('button',{name:'견적 안내로 저장'}).click();
  expect(prompts[0]).toContain('연결된 계정이 없습니다');
  await expect(page.getByText(/마이페이지에는 공개되지 않습니다/)).toBeVisible();
  await expect(page.getByText('견적 118,800원을 저장했습니다.')).toBeVisible();
  await expect(page.getByText(publicStatus)).toHaveCount(0);
});
test('unsuccessful status check disables publication', async ({page}) => {
  await page.goto('/tests/admin-qa/?case=error');
  await expect(page.getByRole('button',{name:'공개 상태 다시 확인'})).toBeVisible();
  await expect(page.getByRole('button',{name:title})).toHaveCount(0);
  await expect(page.getByText(publicStatus)).toHaveCount(0);
});
test('successful save with checkout denied never claims online availability',async({page})=>{
  page.on('dialog',d => d.accept());
  await page.goto('/tests/admin-qa/?case=denied');
  await page.getByLabel('단가 (원)',{exact:true}).fill('27000');
  await page.getByRole('button',{name:title}).click();
  await expect(page.getByRole('alert')).toContainText('상담 확인이 필요합니다.');
  await expect(page.getByText(publicStatus)).toHaveCount(0);
});
