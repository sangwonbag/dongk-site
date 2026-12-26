import {test,expect} from "@playwright/test";
import {fixture} from "./disposablePg.mjs";

const base="http://127.0.0.1:4157";
const amount="29,744,000원";
const marker="검수 현장 'A동'";
const publicNote="견적에 운반비를 포함했습니다.";
const pixel=Buffer.from("R0lGODlhAQABAAAAACwAAAAAAQABAAA=","base64");
async function isolate(page,handler) {
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base) return route.abort();
    if(url.pathname.startsWith("/images/")) return route.fulfill({contentType:"image/gif",body:pixel});
    return route.continue();
  });
  await page.exposeFunction("journeyPg",handler);
}
async function fits(page) {
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

for (const [width,payment] of [[390,"bank_transfer"],[1280,"store_payment"]]) {
  test(`real PG17 quote request, issue, customer acceptance and receipt ${width}px ${payment}`,async({page,browser})=>{
    const second=width===1280;
    const pg=fixture(second);
    const viewport={width,height:850};
    await page.setViewportSize(viewport);
    await isolate(page,pg.customer);
    const failures=[];
    page.on("pageerror",e=>failures.push(e.message));
    const ordersBefore=pg.countOrders();

    await test.step("Submit mixed materials and open pending quote",async()=>{
      await page.goto("/tests/journey-qa/"+(second?"?second":""));
      await expect(page.locator("#quote-name")).toHaveValue("검수 거래처");
      await expect(page.locator(".quote-selection")).toContainText("TS5548P");
      await expect(page.locator(".quote-selection")).not.toContainText("CART-ONLY");
      await page.locator("#quote-region").fill(marker);
      await page.locator(".privacy-consent input[type=checkbox]").check();
      await fits(page);
      await page.locator(".btn-submit").click();
      await expect(page.locator(".success-receipt")).toContainText("EST-");
      await expect(page.locator(".success-receipt")).toContainText(pg.inquiry.slice(0,8).toUpperCase());
      await page.getByRole("button",{name:"내 견적 확인하기",exact:true}).click();
      await expect(page.locator(".mq-stage")).toHaveText("견적 준비 중");
      await expect(page.locator(".mq-detail")).toContainText("1,001박스");
      await expect(page.locator(".mq-detail")).toContainText("2.25m");
      await expect(page.locator(".mq-pay")).toHaveCount(0);
      await fits(page);
    });

    await test.step("Open the submitted inquiry in a separate operator context and publish",async()=>{
      const admin=await browser.newPage({viewport});
      try {
        await isolate(admin,pg.admin);
        admin.on("pageerror",e=>failures.push(e.message));
        const prompts=[];
        admin.on("dialog",async d=>{prompts.push(d.message());await d.accept();});
        await admin.goto(base+"/tests/journey-qa/?admin");
        const issue=admin.getByRole("button",{name:"견적 확정 · 고객에게 공개"});
        await expect(issue).toBeDisabled();
        const exact=label=>admin.getByLabel(label,{exact:true});
        await expect(exact("제품번호").first()).toHaveValue("TS5548P");
        await expect(exact("제품번호").nth(1)).toHaveValue("ZJ-42");
        await expect(exact("수량").first()).toHaveValue("1,001");
        await expect(exact("수량").nth(1)).toHaveValue("2.25");
        await expect(exact("단가 (원)").first()).toHaveValue("");
        await exact("단가 (원)").first().fill("27000");
        await exact("단가 (원)").nth(1).fill("4000");
        await exact("운반비").fill("5000");
        await exact("할인 금액").fill("1000");
        await exact("고객에게 보이는 안내 사항").fill(publicNote);
        await expect(admin.locator(".iq-total dd")).toHaveText(amount);
        await expect(issue).toBeEnabled();
        await fits(admin);
        await issue.click();
        await expect(admin.locator(".iq-publication")).toContainText("고객이 마이페이지에서 견적을 확인하고 주문을 진행할 수 있습니다");
        expect(prompts).toHaveLength(1);
        expect(prompts[0]).toContain(amount);
        expect(pg.issued).toMatchObject({inquiry_id:pg.inquiry,revision:1,stage:"quoted"});
      } finally {await admin.close();}
    });

    await test.step("Refresh customer detail, verify issued total and consent, then submit",async()=>{
      await page.getByRole("button",{name:"새로고침"}).click();
      await expect(page.locator(".mq-stage")).toHaveText("견적 확정");
      await expect(page.locator(".mq-total strong")).toHaveText(amount);
      await expect(page.locator(".mq-detail")).toContainText(publicNote);
      await expect(page.locator(".mq-detail")).toContainText(marker);
      await fits(page);
      await page.locator(".mq-pay").click();
      await expect(page.locator(".cq-total dd")).toHaveText(amount);
      await expect(page.locator(".cq-place")).toContainText(marker);
      await expect(page.locator(".cq-review")).toContainText("2,704,000원");
      await expect(page.locator(".cq-contact input").first()).toHaveValue("검수 거래처");
      await page.locator('input[value="'+payment+'"]').check();
      await page.getByPlaceholder("번지, 동·호수 등").fill("201호");
      const submit=page.locator(".cq-submit");
      await submit.click();
      await expect(page.locator(".cq-alert")).toContainText("동의");
      expect(pg.charge).toBeNull();
      expect(pg.countOrders()).toBe(ordersBefore);
      const required=page.locator('.cq-review input[type=checkbox][required]');
      await required.nth(0).check();
      await required.nth(1).check();
      await fits(page);
      await submit.click();
    });

    await test.step("Verify receipt, persisted order and replay protection",async()=>{
      await expect(page.locator(".success-banner-title")).toContainText("주문이 접수되었습니다");
      await expect(page.locator(".order-no")).toHaveText(pg.accepted.order_no);
      await expect(page.locator(".price-highlight")).toHaveText(amount);
      await expect(page.locator(".pay-next-card")).toContainText(second?"방문결제 안내":"계좌이체 안내");
      await expect(page.locator(".pay-next-account")).toHaveCount(second?0:1);
      await expect(page.locator(".item-row-card")).toHaveCount(2);
      await expect(page.locator("body")).not.toContainText("QA_INTERNAL");
      await fits(page);
      expect(pg.charge.p_form).toMatchObject({agreeOrder:true,agreeDelivery:true,payment,quotedAddress:marker,expectedTotal:29744000});
      expect(pg.accepted).toMatchObject({
        confirmed_quote:true,repeat_request:false,payment_status:"unpaid",address:marker,address_detail:"201호",
        subtotal:27040000,shipping_fee:5000,total_amount:29744000
      });
      expect(pg.accepted.order_items).toEqual(expect.arrayContaining([
        expect.objectContaining({product_code:"TS5548P",quantity:1001,unit_price:27000,category:"데코타일"}),
        expect.objectContaining({product_code:"ZJ-42",quantity:2.25,unit_price:4000})
      ]));
      expect(pg.converted()).toMatchObject({stage:"converted",checkout_available:false,order_id:pg.accepted.id});
      expect(pg.calls.filter(name=>name==="dk_checkout_store_quote")).toHaveLength(1);
      expect(pg.replay()).toMatchObject({repeat_request:true,id:pg.accepted.id});
      expect(pg.countOrders()).toBe(ordersBefore+1);
      await page.locator(".pay-next-orders").click();
      await expect(page.getByTestId("orders")).toBeVisible();
      expect(failures).toEqual([]);
    });
  });
}
