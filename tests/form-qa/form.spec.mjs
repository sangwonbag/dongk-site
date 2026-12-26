import { test, expect } from "@playwright/test";
const quantities = page => page.locator('[aria-label="수량 입력"]');
async function payloads(page) {
  return JSON.parse(await page.getByTestId("submissions").textContent());
}
async function checkWidth(page) {
  const info = await page.evaluate(()=>({
    viewport:document.documentElement.clientWidth, content: document.documentElement.scrollWidth,
    right: Math.max(0,...[...document.querySelectorAll('.quote-selection input, .quote-selection button, .btn-submit, .quote-receipt-next button, .success-footer-actions button')].map(el=>el.getBoundingClientRect().right))
  }));
  expect(info.content).toBeLessThanOrEqual(info.viewport+1);
  expect(info.right).toBeLessThanOrEqual(info.viewport+1);
}
async function prepare(page, width, guest=false) {
  await page.setViewportSize({width,height:850});
  await page.goto("/tests/form-qa/" + (guest ? "?guest" : ""));
  await expect(page.locator(".quote-selection")).toContainText("TS5548P");
  await expect(page.locator(".quote-selection")).toContainText("ZJ-42");
  await expect(page.locator(".quote-selection")).not.toContainText("CART-ONLY");
  await expect(quantities(page)).toHaveCount(2);
  await expect(quantities(page).first()).toHaveValue("1001");
  await expect(quantities(page).nth(1)).toHaveValue("2.25");
  if (guest) {
    await page.locator("#quote-name").fill("테스트 비회원");
    await page.locator("#quote-phone").fill("010-0000-0000");
  } else {
    await expect(page.locator("#quote-name")).toHaveValue("테스트 거래처");
    await expect(page.locator("#quote-phone")).toHaveValue("010-0000-0000");
  }
  await page.locator("#quote-region").fill("경기 하남시");
  await page.locator(".privacy-consent input[type=checkbox]").check();
  await checkWidth(page);
}
for (const width of [320,390,768,1280]) {
  test(`mixed quote actual form, request payload and linked receipt ${width}px`,async({page})=>{
    await prepare(page,width);
    const submit=page.locator(".btn-submit");
    expect((await submit.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await submit.click();
    await expect(page.locator(".success-receipt")).toContainText("EST-SAMPLE");
    const got=await payloads(page);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({work_type:"자재만 구매",site_address:"경기 하남시"});
    expect(got[0].selected_items.map(i=>[i.product_code,i.quantity,i.unit,i.unit_price])).toEqual([
      ["TS5548P",1001,"BOX",0],["ZJ-42",2.25,"m",0]
    ]);
    expect(JSON.stringify(got)).not.toContain("CART-ONLY");
    await expect(page.getByTestId("guest-cta")).toHaveCount(0);
    await checkWidth(page);
    const detail=page.getByRole("button",{name:"내 견적 확인하기",exact:true});
    await expect(detail).toBeVisible();
    await detail.click();
    await expect(page.getByTestId("qa-path")).toHaveText("/mypage/estimates?quote=sample");
  });
}
for (const width of [390,1280]) {
  test(`too-precise quantity stays editable and cannot be submitted ${width}px`,async({page})=>{
    await prepare(page,width);
    const field=quantities(page).nth(1);
    await field.fill("0.001");
    await field.blur();
    await expect(field).toHaveValue("0.001");
    const submit=page.locator(".btn-submit");
    if (await submit.isEnabled()) await submit.click();
    await expect(page.locator(".quote-quick-form")).toContainText(/소수|수량을 다시|0\.01/);
    expect(await payloads(page)).toEqual([]);
    await expect(page.locator(".success-receipt")).toHaveCount(0);
    await field.fill("2.65");
    await submit.click();
    await expect(page.locator(".success-receipt")).toContainText("EST-SAMPLE");
    const got=await payloads(page);
    expect(got).toHaveLength(1);
    expect(got[0].selected_items.map(i=>i.quantity)).toEqual([1001,2.65]);
  });
}
test("guest quote receipt presents account linking without exposing the claim secret",async({page})=>{
  await prepare(page,390,true);
  await page.locator(".btn-submit").click();
  await expect(page.locator(".success-receipt")).toContainText("EST-SAMPLE");
  await expect(page.getByTestId("guest-cta")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("a".repeat(64));
  expect(await payloads(page)).toHaveLength(1);
});
