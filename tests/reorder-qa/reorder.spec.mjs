import {test,expect} from '@playwright/test';
for (const width of [320,390,768,1280]) {
 test(`sample reorder ${width}px / selection, qty and checkout`,async ({page})=>{
  await page.setViewportSize({width,height:850});
  await page.goto('/tests/reorder-qa/');
  await page.getByRole('button',{name:'다시 주문',exact:true}).click();
  const panel=page.getByRole('region',{name:'다시 주문'});
  await expect(panel.getByText('29,700원/박스')).toBeVisible();
  await expect(panel.getByText('89,100원',{exact:true})).toBeVisible();
  const checkout=panel.getByRole('button',{name:'주문·결제'});
  await expect(checkout).toBeDisabled();
  await panel.getByRole('checkbox',{name:'동신 샘플 자재 선택'}).uncheck();
  await expect(checkout).toBeEnabled();
  await panel.getByRole('button',{name:'KCC 센스타일 트랜디 TS5548P 수량 늘리기'}).click();
  await expect(panel.getByText('118,800원',{exact:true})).toBeVisible();
  const dimensions=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll('.reorder-actions button')].map(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,right:el.getBoundingClientRect().right}))}));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width+1);
  for(const button of dimensions.buttons){expect(button.width).toBeGreaterThanOrEqual(44);expect(button.height).toBeGreaterThanOrEqual(44);expect(button.right).toBeLessThanOrEqual(width);}
  await checkout.click();
  const route=JSON.parse(await page.getByTestId('route-state').textContent());
  expect(route.purchaseMode).toBe('reorder');expect(route.reorderOwnerId).toBe('qa-sample-customer');
  expect(route.reorderItems).toHaveLength(1);expect(route.reorderItems[0]).toMatchObject({quantity:4,price:27000,product_id:100920});
 });
}
test('quote keeps exact selected historical material and never copies old price',async ({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/tests/reorder-qa/');
 await page.getByRole('button',{name:'다시 주문',exact:true}).click();
 await page.getByRole('button',{name:'선택 자재 견적문의'}).click();
 const route=JSON.parse(await page.getByTestId('route-state').textContent());
 expect(route.quoteItems).toHaveLength(2);
 expect(route.quoteItems.map(row=>row.code)).toEqual(['TS5548P','AH6105']);
 expect(route.quoteItems.map(row=>row.quantity)).toEqual([3,2]);expect(route.quoteItems[0].unit_price).toBeUndefined();
});
