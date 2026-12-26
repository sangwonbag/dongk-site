import { test, expect } from "@playwright/test";

for (const viewport of [{width:320,height:740},{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]) {
  test.describe("appearance filters " + viewport.width, () => {
    test.use({viewport});
    test("select, intersect, reload, clear and preserve exact SKU search", async ({page}) => {
      await page.goto("/materials");
      const guide = page.locator("#dk-home-guide[open]");
      if (await guide.isVisible()) await guide.getByRole("button",{name:"닫기",exact:true}).click();
      const color = page.locator("#materials-color");
      const pattern = page.locator("#materials-pattern");
      await expect(color).toBeVisible({timeout:30000});
      await color.selectOption("gray");
      await expect(page).toHaveURL(/color=gray/);
      await expect(page.locator(".results-info")).toContainText(/총\s*\d+개 상품/, {timeout:30000});
      await pattern.selectOption("wood");
      await expect(page).toHaveURL(/pattern=wood/);
      await expect(page.locator(".materials-appearance-note")).toContainText("상품명·카탈로그");
      await page.reload();
      await expect(color).toHaveValue("gray");
      await expect(pattern).toHaveValue("wood");
      await expect(page.locator(".results-info")).toContainText(/총\s*\d+개 상품/, {timeout:30000});
      const geometry = await page.locator(".materials-appearance-fields select").evaluateAll(els => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        sizes: els.map(el => {const r=el.getBoundingClientRect();return {width:r.width,height:r.height};})
      }));
      expect(geometry.overflow).toBe(false);
      expect(geometry.sizes.every(r => r.width > 90 && r.height >= 44)).toBe(true);
      await page.getByRole("button",{name:"조건 해제",exact:true}).click();
      await expect(color).toHaveValue("all");
      await expect(pattern).toHaveValue("all");
      expect(new URL(page.url()).searchParams.has("color")).toBe(false);
      await page.goto("/materials?q=TS5548P");
      await expect(page.locator(".material-card").filter({hasText:"TS5548P"}).first()).toBeVisible({timeout:30000});
    });
  });
}
