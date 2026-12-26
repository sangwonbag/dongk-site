import {test,expect} from "@playwright/test";

const key="dk:guest-quote:pending";
const marker="SAMPLE-ONLY-RECEIPT-NOT-A-CREDENTIAL";
const byName=(page,name)=>page.getByRole("button",{name,exact:true});
const counts=page=>page.evaluate(()=>[window.__qa.submitted,window.__qa.attempts,window.__qa.linked]);
const stored=page=>page.evaluate(k=>Boolean(sessionStorage.getItem(k)),key);
async function begin(page,width=390){
  const urls=[];
  page.on("request",request=>urls.push(request.url()));
  page.on("framenavigated",frame=>urls.push(frame.url()));
  await page.setViewportSize({width,height:840});
  await page.goto("/tests/guest-qa/");
  await byName(page,"비회원 접수").click();
  await expect(byName(page,"로그인하고 견적 연결")).toBeVisible();
  expect(await counts(page)).toEqual([1,0,0]);
  expect(await stored(page)).toBe(false);
  await byName(page,"로그인하고 견적 연결").click();
  await expect(byName(page,"샘플 로그인 완료")).toBeVisible();
  expect(await counts(page)).toEqual([1,0,0]);
  expect(await stored(page)).toBe(true);
  await byName(page,"샘플 로그인 완료").click();
  await expect(page.getByText("EST-A1234567 · 확인용 거래처",{exact:true})).toBeVisible();
  await expect(byName(page,"이 계정에 견적 연결")).toBeEnabled();
  expect(await counts(page)).toEqual([1,0,0]);
  expect(await page.locator("body").innerText()).not.toContain(marker);
  const rects=await page.evaluate(()=>({
    w:document.documentElement.scrollWidth,
    rects:[...document.querySelectorAll(".dk-guest-link button")].map(el=>{
      const {left,right,height}=el.getBoundingClientRect();return {left,right,height};
    })
  }));
  expect(rects.w).toBeLessThanOrEqual(width+1);
  expect(rects.rects).toHaveLength(2);
  for(const rect of rects.rects){expect(rect.left).toBeGreaterThanOrEqual(0);expect(rect.right).toBeLessThanOrEqual(width);expect(rect.height).toBeGreaterThanOrEqual(44);}
  return urls;
}
async function confirm(page,urls,attempts=1){
  await byName(page,"이 계정에 견적 연결").click();
  await expect(page.getByRole("heading",{name:"내 견적"})).toBeVisible();
  expect(await counts(page)).toEqual([1,attempts,1]);
  expect(await stored(page)).toBe(false);
  expect(new URL(page.url()).search).toBe("?quote=a1234567-aaaa-4aaa-baaa-aaaaaaaaaaaa");
  for(const url of urls.concat(page.url())){
    expect(url).not.toContain(marker);
    expect(url).not.toMatch(/[?&#](receipt|token|p_receipt)=/i);
  }
}
for(const width of [320,390,1280]) test(`guest explicit opt-in ${width}px, no receipt URL, one request`,async({page})=>{
  const urls=await begin(page,width);
  await confirm(page,urls);
});
test("identity changed after login cannot attach another account; valid retry succeeds",async({page})=>{
  const urls=await begin(page);
  await page.evaluate(()=>{window.__qa.owner="other-sample-account";});
  await byName(page,"이 계정에 견적 연결").click();
  await expect(page.getByRole("alert")).toContainText("계정이 바뀌었습니다");
  expect(await counts(page)).toEqual([1,0,0]);
  expect(await stored(page)).toBe(true);
  await page.evaluate(()=>{window.__qa.owner=window.__qa.current.id;});
  await confirm(page,urls);
});
test("failed attachment keeps receipt and allows explicit retry",async({page})=>{
  const urls=await begin(page,1280);
  await page.evaluate(()=>{window.__qa.failOnce=true;});
  await byName(page,"이 계정에 견적 연결").click();
  await expect(page.getByRole("alert")).toContainText("이미 연결되었거나 연결 기한이 지난");
  expect(await counts(page)).toEqual([1,1,0]);
  expect(await stored(page)).toBe(true);
  await confirm(page,urls,2);
});
test("declining the link clears pending receipt without RPC",async({page})=>{
  await begin(page);
  await byName(page,"연결 안 함").click();
  await expect(page.locator(".dk-guest-link")).toHaveCount(0);
  expect(await counts(page)).toEqual([1,0,0]);
  expect(await stored(page)).toBe(false);
});
test("expired session record is removed on mount",async({page})=>{
  await page.addInitScript(k=>sessionStorage.setItem(k,JSON.stringify({id:"test",receipt:"expired-sample",until:Date.now()-1000})),key);
  await page.goto("/tests/guest-qa/");
  await expect(byName(page,"비회원 접수")).toBeVisible();
  await expect(page.locator(".dk-guest-link")).toHaveCount(0);
  expect(await stored(page)).toBe(false);
  expect(await counts(page)).toEqual([0,0,0]);
});
