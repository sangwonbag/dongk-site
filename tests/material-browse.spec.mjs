import { test, expect } from "@playwright/test";

for (const viewport of [{width:320,height:740},{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]) {
  test.describe("photo browsing + compare " + viewport.width, () => {
    test.use({viewport});
    test("browse two swatches, preserve draft and compare recorded specs", async ({page}) => {
      await page.goto("/materials");
      const cards = page.locator(".materials-grid .material-card");
      await expect(cards.nth(1)).toBeVisible({timeout:30000});
      const guide = page.locator("#dk-home-guide[open]");
      if (await guide.isVisible()) await guide.getByRole("button",{name:"닫기",exact:true}).click();
      await page.getByRole("button",{name:"사진 모아보기",exact:true}).click();
      await expect(page.locator(".materials-grid-photos")).toBeVisible();
      await expect(cards.first().locator(".material-compact-code")).toBeVisible();
      const geometry = await cards.evaluateAll(elements => {
        const a=elements[0].getBoundingClientRect(), b=elements[1].getBoundingClientRect();
        const first=elements[0].querySelectorAll(".catalog-action-row button");
        return {row:Math.abs(a.top-b.top)<2, width:a.width, buttons:[...first].map(x=>x.getBoundingClientRect().height), overflow:document.documentElement.scrollWidth>innerWidth};
      });
      expect(geometry.row).toBe(true);
      expect(geometry.buttons.every(h=>h>=44)).toBe(true);
      expect(geometry.overflow).toBe(false);
      await cards.nth(0).getByRole("button",{name:"샘플북 담기",exact:true}).click();
      await cards.nth(1).getByRole("button",{name:"샘플북 담기",exact:true}).click();
      await expect(page.getByRole("link",{name:"담은 목록 2/12"})).toBeVisible();
      await page.getByRole("group",{name:"자재 보기 방식"}).getByRole("button",{name:"상세 보기",exact:true}).click();
      await expect(cards.first().locator(".card-actions")).toBeVisible();
      await expect(cards.first().getByRole("button",{name:"샘플북 담김",exact:true})).toBeVisible();
      await page.getByRole("link",{name:/담은 자재 비교·공유/}).click();
      await expect(page.getByRole("button",{name:"자재 2개 나란히 비교"})).toBeVisible({timeout:30000});
      await page.getByRole("button",{name:"자재 2개 나란히 비교"}).click();
      const table=page.getByRole("region",{name:"자재별 사진 및 규격 비교표"});
      await expect(table).toBeVisible();
      await expect(table.getByRole("rowheader",{name:"규격",exact:true})).toBeVisible();
      await expect(table.getByRole("rowheader",{name:"두께",exact:true})).toBeVisible();
      await expect(table).not.toContainText(/\d+[,\d]*원/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    });
  });
}
