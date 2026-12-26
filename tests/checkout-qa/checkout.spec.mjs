import { test,expect } from "@playwright/test";

const submit = page => page.locator(".cq-submit");
const consent = page => page.locator('.cq-review input[required][type="checkbox"]');
const log = async page => JSON.parse(await page.getByTestId("log").textContent());
const money = "29,744,000원";

async function fits(page) {
  const issues = await page.evaluate(()=>{
    const width = document.documentElement.clientWidth;
    const errors = [];
    if (document.documentElement.scrollWidth > width+1) errors.push("Document exceeds viewport by "+(document.documentElement.scrollWidth-width));
    for (const el of document.querySelectorAll("button,input,a,.mq-total strong,.cq-total dd,.item-row-total,.price-highlight,.pay-next-amount strong,.pay-next-account strong")) {
      const rect = el.getBoundingClientRect();
      if (rect.width<1) continue;
      const clip = el.closest(".items-collapse-card")?.getBoundingClientRect();
      if (rect.left < -1 || rect.right>width+1 || (clip && rect.right>clip.right+1)) {
        errors.push([el.className,el.textContent.slice(0,50),rect.left,rect.right,width]);
      }
    }
    return errors;
  });
  expect(issues).toEqual([]);
}
async function open(page, scenario, width=390) {
  await page.setViewportSize({width,height:844});
  await page.goto("/tests/checkout-qa/?case="+scenario);
}
async function detailToCheckout(page, scenario, width) {
  await open(page,scenario,width);
  await expect(page.locator(".mq-total strong")).toHaveText(money);
  await fits(page);
  await page.locator(".mq-pay").click();
}
async function ready(page, scenario, width) {
  await detailToCheckout(page,scenario,width);
  await expect(submit(page)).toBeEnabled();
  await expect(page.locator(".cq-total dd")).toHaveText(money);
  await expect(page.locator(".cq-review")).toContainText("2,704,000원");
  await expect(page.locator(".cq-review")).toContainText("−1,000원");
  await expect(page.locator(".cq-checkout")).toContainText("1,001박스");
  await expect(page.locator(".cq-checkout")).toContainText("2.25m");
  await expect(page.locator(".cq-contact input").first()).toHaveValue("수령 테스트");
  await expect(page.locator(".cq-contact input[type=tel]")).toHaveValue("010-0000-0000");
  await expect(page.locator(".cq-place")).toContainText("경기 하남시");
  expect((await submit(page).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await fits(page);
}
async function agree(page) {
  await expect(consent(page)).toHaveCount(2);
  await consent(page).nth(0).check();
  await consent(page).nth(1).check();
}
async function complete(page) {
  await expect(page.locator(".success-banner-title")).toContainText("주문이 접수되었습니다");
  await expect(page.locator(".success-banner-meta .order-no")).toHaveText("QA-123456");
  await expect(page.locator(".order-complete-progress-bar")).toContainText("견적 확인");
  await expect(page.locator(".price-highlight")).toHaveText(money);
  await expect(page.locator(".order-complete-grid-v3")).toContainText("5,000원 (견적 반영)");
  await expect(page.locator(".item-row-card")).toHaveCount(2);
  await fits(page);
}

for (const width of [320,390,768,1280]) {
  for (const payment of ["bank_transfer","store_payment"]) {
    test(`confirmed quote to receipt at ${width}px via ${payment}`, async ({page})=>{
      await ready(page,payment,width);
      const bank = payment==="bank_transfer";
      await page.locator('input[value="'+payment+'"]').check();
      await page.getByPlaceholder("번지, 동·호수 등").fill("101호");
      if (bank) {
        await page.getByLabel(/입금자명/).fill("테스트 입금");
        await page.getByLabel("세금계산서 발행 요청").check();
      } else await expect(page.getByLabel(/입금자명/)).toHaveCount(0);
      await agree(page);
      await submit(page).click();
      await complete(page);
      const data=await log(page);
      expect(data.reads).toEqual(Array(2).fill({p_inquiry_id:"sample",p_customer:"qa-customer"}));
      expect(data.charges).toHaveLength(1);
      expect(data.charges[0]).toMatchObject({
        p_inquiry_id:"sample",p_customer:"qa-customer",p_revision:4,p_form:{
          agreeDelivery:true,agreeOrder:true,expectedTotal:29744000,quotedAddress:"경기 하남시",
          name:"수령 테스트",phone:"010-0000-0000",detail:"101호",payment,
          ...(bank ? {invoice:true,payer:"테스트 입금"} : {})
        }
      });
      expect(data.notices).toEqual([{id:"test-order",recipient:"customer"}]);
      const next=page.locator(".pay-next-card");
      await expect(next).toContainText(bank ? "계좌이체 안내" : "방문결제 안내");
      await expect(next).toContainText(bank ? "입금대기" : "방문결제 대기");
      await expect(next).not.toContainText("착불 운임");
      if (bank) {
        await expect(page.locator(".pay-next-amount strong")).toHaveText(money);
        await expect(page.getByRole("button",{name:"계좌번호 복사"})).toBeVisible();
      } else {
        await expect(page.locator(".pay-next-account")).toHaveCount(0);
        await expect(page.locator(".pay-next-amount")).toHaveCount(0);
      }
      await page.locator(".pay-next-orders").click();
      await expect(page.getByTestId("orders")).toBeVisible();
    });
  }
}

test("invalid receiver and each missing consent block submission until corrected",async({page})=>{
  await ready(page,"validation");
  const phone = page.locator(".cq-contact input[type=tel]");
  await phone.fill("010");
  await submit(page).click();
  await expect(page.getByRole("alert")).toContainText("연락처");
  await phone.fill("010-0000-0000");
  for (const n of [0,1]) {
    await consent(page).nth(n).check();
    await submit(page).click();
    await expect(page.getByRole("alert")).toContainText("동의");
    expect((await log(page)).charges).toHaveLength(0);
    await consent(page).nth(n).uncheck();
  }
  await agree(page);
  await submit(page).click();
  await complete(page);
  expect((await log(page)).charges).toHaveLength(1);
});

for(const scenario of ["expired","revised"]){
  test(`revalidation on entering checkout blocks a quote that is ${scenario}`,async({page})=>{
    await detailToCheckout(page,scenario,320);
    await expect(page.getByRole("alert")).toContainText(scenario==="expired" ? "유효기간" : "수정");
    await expect(submit(page)).toHaveCount(0);
    await fits(page);
    await page.getByRole("link",{name:"내 견적 다시 확인"}).click();
    await expect(page.locator(".mq-detail")).toBeVisible();
    if (scenario==="expired") {
      await expect(page.locator(".mq-pay")).toHaveCount(0);
      await expect(page.locator(".mq-stage")).toHaveText("유효기간 만료");
    } else {
      await expect(page.locator(".mq-total strong")).toHaveText("29,755,000원");
      await page.locator(".mq-pay").click();
      await expect(page.locator(".cq-total dd")).toHaveText("29,755,000원");
    }
    expect((await log(page)).charges).toHaveLength(0);
  });
}

for(const scenario of ["retry","lost-response"]){
  test(`recheck order before another submit after ${scenario}`,async({page})=>{
    await ready(page,scenario);
    await agree(page);
    await submit(page).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(submit(page)).toBeDisabled();
    expect((await log(page)).charges).toHaveLength(1);
    await page.getByRole("link",{name:"내 견적 다시 확인"}).click();
    await expect(page.locator(".mq-detail")).toBeVisible();
    if(scenario==="lost-response"){
      await expect(page.locator(".mq-pay")).toHaveCount(0);
      await expect(page.locator(".mq-orders")).toHaveAttribute("href","/orders");
      expect((await log(page)).charges).toHaveLength(1);
    } else {
      await page.locator(".mq-pay").click();
      await expect(submit(page)).toBeEnabled();
      await expect(consent(page).first()).not.toBeChecked();
      await agree(page);
      await submit(page).click();
      await complete(page);
      const data=await log(page);
      expect(data.charges).toHaveLength(2);
      expect(data.notices).toHaveLength(1);
    }
  });
}

test("duplicate form submissions issue a single checkout request",async({page})=>{
  await ready(page,"slow");
  await agree(page);
  await page.locator(".cq-grid").evaluate(form=>{form.requestSubmit();form.requestSubmit();});
  await complete(page);
  expect((await log(page)).charges).toHaveLength(1);
});
test("repeat receipt suppresses duplicate notification and another buyer cannot read it",async({page})=>{
  await ready(page,"repeat");
  await agree(page);
  await submit(page).click();
  await complete(page);
  expect((await log(page)).notices).toHaveLength(0);
  await open(page,"foreign-receipt");
  await expect(page.locator(".order-complete-error-box")).toBeVisible();
  await expect(page.locator(".pay-next-card")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("QA-123456");
});
test("different account cannot use a checkout from another session",async({page})=>{
  await open(page,"other-user");
  await expect(page.getByRole("button",{name:"고객 계정 로그인"})).toBeVisible();
  await expect(page.locator(".cq-total")).toHaveCount(0);
  expect(await log(page)).toEqual({reads:[],charges:[],notices:[]});
});
test("unverified business sees the gate without a live payment button",async({page})=>{
  await detailToCheckout(page,"pending",320);
  await expect(page.locator(".cq-review fieldset")).toBeVisible();
  await expect(submit(page)).toBeDisabled();
  await fits(page);
  expect((await log(page)).charges).toHaveLength(0);
});
