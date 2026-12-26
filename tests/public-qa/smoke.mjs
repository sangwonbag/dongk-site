// Anonymous production smoke. GET requests only. No personal data or submission.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch();
const url="https://dkfloor.co.kr";
const views=[320,390,768,1280];
try {
  // This job may start before the production domain switches over.
  const warm=await browser.newContext({serviceWorkers:"block"});
  await warm.route("**/*",route=>["GET","HEAD"].includes(route.request().method())?route.continue():route.abort());
  const landing=await warm.newPage();
  for(let attempt=0;attempt<15;attempt++){
    await landing.goto(url+"/mypage/estimates",{waitUntil:"domcontentloaded",timeout:30000});
    if(await landing.locator(".mq-message .mq-primary").isVisible({timeout:1000})||await landing.locator(".mq-message .mq-primary").waitFor({timeout:5500}).then(()=>true).catch(()=>false))break;
    if(attempt===14)throw Error("The new guest view has not reached the live domain yet");
    await new Promise(resolve=>setTimeout(resolve,19000));
  }
  await warm.close();
  for(const width of views) {
    const ctx=await browser.newContext({locale:"ko-KR",viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,serviceWorkers:"block"});
    await ctx.route("**/*",route=>{
      const r=route.request();
      return !["GET","HEAD"].includes(r.method())||["image","media"].includes(r.resourceType())||/google-analytics|googletagmanager|wcslog|facebook.net/.test(r.url())?route.abort():route.continue();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(12500);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.name));
    for(const [path,marker] of [["/mypage/estimates",".mq-message .mq-primary"],["/estimate/request",".quote-quick-form .btn-submit"]]){
      const r=await page.goto(url+path,{waitUntil:"domcontentloaded",timeout:30000});
      assert.equal(r.status(),200);
      const element=page.locator(marker);
      await element.waitFor({state:"visible"});
      await page.evaluate(()=>document.fonts.ready);
      await element.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      const layout=await element.evaluate(el=>{
        const box=el.getBoundingClientRect();
        const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
        return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
          x:Math.round(box.x),right:Math.round(box.right),height:Math.round(box.height),covered:!(hit===el||el.contains(hit))};
      });
      console.log("Live anonymous layout",width,path,layout);
      assert.ok(layout.scroll<=layout.client+1 && layout.x>=-1 && layout.right<=layout.client+1 && layout.height>=40 && !layout.covered);
      if(path==="/estimate/request"){
        for(const field of ["#quote-name","#quote-phone","#quote-region"])assert.equal(await page.locator(field).isVisible(),true);
      }
    }
    assert.deepEqual(errors,[]);
    await ctx.close();
  }
} finally {await browser.close()}
