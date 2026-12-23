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
      await page.getByRole("link",{name:"담은 목록 1/12"}).click();
      const input = page.getByLabel("공유 링크");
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
        const result = recipient.getByLabel("공유 링크");
        await expect(result).toBeVisible();
        await recipient.goto(await result.inputValue());
        await expect(recipient.getByRole("heading",{name:"선택한 자재"})).toBeVisible();
        expect(await recipient.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      } finally { await guest.close(); }
    });
  });
}
