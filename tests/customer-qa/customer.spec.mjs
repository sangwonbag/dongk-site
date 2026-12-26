import {test, expect} from "@playwright/test";
async function fits(page) {
  const { body, viewport, edge } = await page.evaluate(() => ({
    body: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    edge: Math.max(0, ...Array.from(document.querySelectorAll(".mq-section a,.mq-section button,.mq-detail strong")).map(el=>el.getBoundingClientRect().right))
  }));
  expect(body).toBeLessThanOrEqual(viewport+1);
  expect(edge).toBeLessThanOrEqual(viewport+1);
}
for (const width of [320,390,768,1280]) {
  test(`customer quote list and payment handoff at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:850});
    await page.goto("/tests/customer-qa/");
    await expect(page.locator(".mq-card")).toHaveCount(8);
    await fits(page);
    await page.getByRole("link",{ name:/견적 확인/ }).click();
    await expect(page.locator(".mq-detail")).toContainText("TS5548P");
    await expect(page.locator(".mq-detail")).toContainText("1,001박스");
    await expect(page.locator(".mq-detail")).toContainText("2.25m");
    await expect(page.locator(".mq-total strong")).toHaveText("29,744,000원");
    await expect(page.locator(".mq-pricing")).toContainText("2,704,000원");
    await fits(page);
    const cta=page.getByRole("button",{name:"확인하고 결제하기"});
    await expect(cta).toBeEnabled();
    expect((await cta.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await cta.click();
    const got = JSON.parse(await page.getByTestId("route-state").textContent());
    expect(got).toEqual({pathname:"/checkout", state:{
      purchaseMode:"confirmedQuote", inquiryId:"payable", quoteRevision:4, quoteOwnerId:"qa-sample-customer"
    }});
  });
}
for (const stage of ["pending","expired","converted","consult","foreign","done","failed","offline"]) {
  test(`no duplicate or unauthorized quote checkout when ${stage}`, async ({page})=>{
    await page.setViewportSize({width:320,height:780});
    await page.goto("/tests/customer-qa/?quote="+stage);
    if(stage==="foreign") {
      await expect(page.getByRole("alert")).toContainText("확인할 수 없는 견적");
      await expect(page.locator(".mq-total")).toHaveCount(0);
    } else await expect(page.locator(".mq-detail")).toBeVisible();
    await expect(page.locator(".mq-pay")).toHaveCount(0);
    await fits(page);
    if(stage==="pending") {
      await expect(page.locator(".mq-total")).toHaveCount(0);
      await expect(page.locator(".mq-detail")).toContainText("견적 준비 중");
      await page.getByRole("button",{name:"새로고침"}).click();
      await expect(page.locator(".mq-detail")).toContainText("1,001박스");
    }
    if(stage==="expired") {
      await page.getByRole("button",{name:"다시 견적문의하기"}).click();
      const got = JSON.parse(await page.getByTestId("route-state").textContent());
      expect(got.pathname).toBe("/estimate/request");
      expect(got.state.quoteItems.map(i=>i.quantity)).toEqual([1001,2.25]);
      expect(got.state.quoteItems[0].unitPrice).toBeUndefined();
    }
    if(stage==="converted") await expect(page.getByRole("link",{name:"주문내역 보기"})).toHaveAttribute("href","/orders");
    if(stage==="consult") await expect(page.locator(".mq-detail")).toContainText("현장 일정 확인이 필요합니다.");
    if (["done","failed","offline"].includes(stage)) {
      await expect(page.getByRole("link",{name:/전화 문의/})).toHaveAttribute("href","tel:02-000-0000");
      await expect(page.getByRole("link",{name:"주문내역 보기"})).toHaveCount(0);
      await expect(page.locator(".mq-detail")).not.toContainText("견적 준비 중");
    }
  });
}
for (const user of ["operator","guest"]) {
  test(`customer-only detail gate for ${user}`, async ({page})=>{
    await page.goto("/tests/customer-qa/?quote=payable&user="+user);
    await expect(page.getByRole("button",{name:"고객 계정 로그인"})).toBeVisible();
    await expect(page.locator(".mq-detail")).toHaveCount(0);
    await expect(page.locator(".mq-pay")).toHaveCount(0);
  });
}
