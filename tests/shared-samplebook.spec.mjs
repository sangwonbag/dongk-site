import { test, expect } from "@playwright/test";

for (const viewport of [{width: 1440,height: 900}, {width:390,height:844}]) {
  test.describe("shared samplebook " + viewport.width, () => {
    test.use({viewport});
    test("catalog draft, anonymous share, selection response, no horizontal overflow", async ({page,browser}) => {
      await page.goto("/samplebooks");
      const first = page.getByRole("button", {name:"샘플북 담기", exact:true}).first();
      await expect(first).toBeVisible({timeout:30000});
      await first.click();
      await expect(page.getByRole("link",{name:"담은 목록 1/12"})).toBeVisible();
      await page.reload();
      await expect(page.getByRole("link",{name:"담은 목록 1/12"})).toBeVisible();
      const draftLink = page.getByRole("link",{name:"담은 목록 1/12"});
      await expect(draftLink).toBeVisible();
      expect(await draftLink.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)); })).toBe(true);
      await draftLink.click();
      const input = page.getByRole("textbox",{name:"공유 링크"});
      await expect(input).toBeVisible();
      const url = await input.inputValue();
      const guest = await browser.newContext({viewport});
      try {
        const recipient = await guest.newPage();
        await recipient.goto(url);
        await expect(recipient.getByRole("heading",{name:"추천받은 샘플북"})).toBeVisible();
        await expect(recipient.getByRole("button",{name:"카탈로그 선택"})).toBeVisible();
        await expect(recipient.locator(".sharebook-card")).toHaveCount(1);
        await expect(recipient.locator(".sharebook-card")).not.toContainText(/\d+[,\d]*원/);
        await recipient.getByRole("button",{name:"카탈로그 선택"}).click();
        const result = recipient.getByRole("textbox",{name:"공유 링크"});
        await expect(result).toBeVisible();
        await recipient.goto(await result.inputValue());
        await expect(recipient.getByRole("heading",{name:"선택한 자재"})).toBeVisible();
        expect(await recipient.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      } finally { await guest.close(); }
    });
  });
}

test("product search draft entry and shared exact SKU", async ({page}) => {
  await page.setViewportSize({width:1363,height:933});
  await page.goto("/materials?q=TS5548P");
  const product = page.locator(".material-card").filter({hasText:"TS5548P"}).first();
  await expect(product).toBeVisible({timeout:30000});
  await product.getByRole("button",{name:"샘플북 담기",exact:true}).click();
  const draftLink = page.getByRole("link",{name:"담은 목록 1/12"});
  await expect(draftLink).toBeVisible();
  expect(await draftLink.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
  await draftLink.click();
  await expect(page.getByRole("heading",{name:"나만의 공유 샘플북"})).toBeVisible({timeout:15000});
  await expect(page.locator(".sharebook-card")).toContainText("TS5548P",{timeout:15000});
  await expect(page.locator(".sharebook-card")).not.toContainText(/\d+[,\d]*원/);
});


test.describe("mixed catalog and SKU layout", () => {
  for (const viewport of [{width:320,height:740},{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]) {
    test("adjacent unobstructed actions at " + viewport.width, async ({page}) => {
      await page.setViewportSize(viewport);
      await page.goto("/shared-samplebook?item=b%3Akcc-senstyle-trendy-2025&item=p%3A100920");
      const cards = page.locator(".sharebook-card");
      await expect(cards).toHaveCount(2,{timeout:30000});
      await expect(cards.nth(1)).toContainText("TS5548P",{timeout:15000});
      await expect(page.locator(".floating-buttons-container,.right-float-mobile,.right-float-desktop")).toHaveCount(0);
      const geometry = await cards.evaluateAll((els) => els.map(card => {
        const actions = card.querySelector(".sharebook-card-actions");
        const [link,btn] = [...actions.children].map(el=>el.getBoundingClientRect());
        const rect=card.getBoundingClientRect();
        return { sameRow:Math.abs(link.top-btn.top)<2, gap:btn.left-link.right, bottom:rect.bottom-actions.getBoundingClientRect().bottom, width:rect.width, top:rect.top };
      }));
      for(const g of geometry) {
        expect(g.sameRow).toBe(true);
        expect(g.gap).toBeGreaterThanOrEqual(0);
        expect(g.gap).toBeLessThanOrEqual(12);
        expect(g.bottom).toBeLessThan(24);
      }
      if(viewport.width<680) expect(geometry[1].top).toBeGreaterThan(geometry[0].top);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      const action = cards.nth(1).getByRole("button",{name:"이 자재 선택"});
      await action.scrollIntoViewIfNeeded();
      expect(await action.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
      await action.click();
      await expect(cards.nth(1).getByRole("button",{name:"선택 완료"})).toHaveAttribute("aria-pressed","true");
      const result = page.getByRole("textbox",{name:"공유 링크"});
      await expect(result).toHaveValue(/picked=1&item=p%3A100920$/);
      await expect(page.getByRole("link",{name:"카톡 문의",exact:true})).toBeVisible();
    });
  }
});


test.describe("catalog and product listing card actions", () => {
  for (const viewport of [{width:320,height:740},{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]) {
    test("browse, select and share at " + viewport.width, async ({page}) => {
      await page.setViewportSize(viewport);
      for (const [path, selector] of [["/samplebooks",".sb-card"],["/materials?q=TS5548P",".material-card"]]) {
        await page.goto(path);
        const card=page.locator(selector).first();
        await expect(card).toBeVisible({timeout:30000});
        const row=card.locator(".catalog-action-row");
        const add=row.getByRole("button",{name:"샘플북 담기",exact:true});
        await expect(add).toBeVisible();
        await expect(page.locator(".floating-buttons-container,.right-float-mobile,.right-float-desktop")).toHaveCount(0);
        await expect(page.getByRole("navigation",{name:"자재·시공 상담"})).toBeVisible();
        const geometry=await row.evaluate(el=>{
          const [a,b]=[...el.children].map(x=>x.getBoundingClientRect());
          return {same:Math.abs(a.top-b.top)<2,gap:b.left-a.right,height:Math.min(a.height,b.height),overflow:document.documentElement.scrollWidth>innerWidth};
        });
        expect(geometry.same).toBe(true);
        expect(geometry.gap).toBeGreaterThanOrEqual(0);
        expect(geometry.gap).toBeLessThanOrEqual(12);
        expect(geometry.height).toBeGreaterThanOrEqual(44);
        expect(geometry.overflow).toBe(false);
        await add.scrollIntoViewIfNeeded();
        expect(await add.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);
        await add.click();
        await expect(row.getByRole("button",{name:"샘플북 담김",exact:true})).toHaveAttribute("aria-pressed","true");
        await row.getByRole("button",{name:"샘플북 담김",exact:true}).click();
        await expect(add).toHaveAttribute("aria-pressed","false");
      }
    });
  }
});
