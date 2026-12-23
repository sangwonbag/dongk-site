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
        await expect(recipient.getByRole("button",{name:"이 자재 선택"})).toBeVisible();
        await expect(recipient.locator(".sharebook-card")).toHaveCount(1);
        await expect(recipient.locator(".sharebook-card")).not.toContainText(/\d+[,\d]*원/);
        await recipient.getByRole("button",{name:"이 자재 선택"}).click();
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
