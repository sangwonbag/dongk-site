import {test,expect} from '@playwright/test';
const target='KCC 센스타일 트랜디 TS5548P';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const quoteBox=page=>page.getByRole('checkbox',{name:'동신 샘플 자재 선택'});
const buyBox=page=>page.getByRole('checkbox',{name:target+' 선택'});
const quantity=page=>page.getByRole('spinbutton',{name:target+' 수량',exact:true});
const quoteQty=page=>page.getByRole('spinbutton',{name:'동신 샘플 자재 수량',exact:true});
const route=async page=>JSON.parse(await page.getByTestId('route-state').textContent());
const open=async (page,width)=>{
  await page.setViewportSize({width,height:850});
  await page.goto('/tests/reorder-qa/');
  await button(page,'다시 주문').click();
  await expect(page.getByText('29,700원/박스')).toBeVisible();
  await expect(page.getByText('89,100원',{exact:true})).toBeVisible();
};
async function checkLayout(page,width) {
  const dimensions=await page.evaluate(()=>({
    width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
    bounds:[...document.querySelectorAll('.reorder-panel,.reorder-row,.reorder-summary,.reorder-actions,.reorder-qty>div')]
      .map(el=>({client:el.clientWidth,scroll:el.scrollWidth})),
    buttons:[...document.querySelectorAll('.reorder-actions button,.reorder-qty button')].map(el=>{
      const {width,height,right,left}=el.getBoundingClientRect();
      return {width,height,right,left};
    })
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width+1);
  expect(dimensions.buttons.length).toBeGreaterThan(4);
  for(const box of dimensions.bounds) expect(box.scroll).toBeLessThanOrEqual(box.client+1);
  for(const rect of dimensions.buttons){
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(rect.right).toBeLessThanOrEqual(width);
    expect(rect.left).toBeGreaterThanOrEqual(0);
  }
}
for(const width of [320,390,768,1280]){
  test(`mixed selection ${width}px, purchase and quotation independent, Back restores edits`,async({page})=>{
    await open(page,width);
    await button(page,target+' 수량 늘리기').click();
    await quoteQty(page).fill('2.25');
    await expect(page.getByText('118,800원',{exact:true})).toBeVisible();
    await checkLayout(page,width);
    await button(page,'주문 가능 1종 결제').click();
    const checkout=await route(page);
    expect(checkout.purchaseMode).toBe('reorder');
    expect(checkout.reorderOwnerId).toBe('qa-sample-customer');
    expect(checkout.reorderItems).toHaveLength(1);
    expect(checkout.reorderItems[0]).toMatchObject({quantity:4,price:27000,product_id:100920});
    expect(checkout.remainingQuoteItems).toHaveLength(1);
    expect(checkout.remainingQuoteItems[0]).toMatchObject({code:'AH6105',quantity:2.25});
    await button(page,'다시 선택').click();
    await expect(quantity(page)).toHaveValue('4');
    await expect(quoteQty(page)).toHaveValue('2.25');
    await button(page,'견적 필요 1종 문의').click();
    const remaining=await route(page);
    expect(remaining.inquiry).toHaveLength(1);
    expect(remaining.inquiry[0]).toMatchObject({product_code:'AH6105',quantity:2.25,unit_price:0});
    await button(page,'브라우저 뒤로').click();
    await expect(quantity(page)).toHaveValue('4');
    await expect(quoteQty(page)).toHaveValue('2.25');
    await button(page,'선택 전체 견적문의').click();
    const all=await route(page);
    expect(all.inquiry.map(row=>[row.product_code,row.quantity,row.unit_price])).toEqual([['TS5548P',4,0],['AH6105',2.25,0]]);
  });

  test(`quote-only ${width}px, no zero placeholder, no liquidating quote items`,async({page})=>{
    await open(page,width);
    await buyBox(page).uncheck();
    const panel=page.getByRole('region',{name:'다시 주문'});
    await expect(panel.getByText('견적 후 금액 안내',{exact:true})).toBeVisible();
    await expect(panel.getByText('0원',{exact:true})).toHaveCount(0);
    await expect(panel.getByRole('button',{name:/결제/})).toHaveCount(0);
    await checkLayout(page,width);
    await button(page,'선택 자재 견적문의').click();
    const result=await route(page);
    expect(result.inquiry).toHaveLength(1);
    expect(result.inquiry[0].product_code).toBe('AH6105');
    await button(page,'브라우저 뒤로').click();
    await expect(buyBox(page)).not.toBeChecked();
    await expect(quoteBox(page)).toBeChecked();
  });

  test(`single-item purchase ${width}px, 1001 boxes preserved in checkout return and quote`,async({page})=>{
    await open(page,width);
    await quoteBox(page).uncheck();
    await quantity(page).fill('1001');
    await expect(page.getByText('29,729,700원',{exact:true})).toBeVisible();
    await checkLayout(page,width);
    await button(page,'주문·결제').click();
    await button(page,'다시 선택').click();
    await expect(quantity(page)).toHaveValue('1001');
    await expect(quoteBox(page)).not.toBeChecked();
    await button(page,'주문·결제').click();
    await button(page,'결제에서 견적문의').click();
    await expect(button(page,'결제에서 견적문의')).toHaveCount(0);
    const result=await route(page);
    expect(result.inquiry).toHaveLength(1);
    expect(result.inquiry[0]).toMatchObject({product_code:'TS5548P',quantity:1001,unit_price:0});
  });
}
test('overprecision blocked with feedback; exact fractions and large quantities carry to quote',async({page})=>{
  await open(page,390);
  await quoteBox(page).uncheck();
  for(const value of ['0.001','1.234','0','1000001']){
    await quantity(page).fill(value);
    await expect(page.getByRole('alert')).toContainText('소수점 둘째 자리');
    await expect(button(page,'선택 자재 견적문의')).toBeDisabled();
    await expect(quantity(page)).toHaveValue(value);
  }
  for(const value of ['0.01','100001','1000000']){
    await quantity(page).fill(value);
    await expect(page.getByText('견적 후 금액 안내',{exact:true})).toBeVisible();
    await button(page,'선택 자재 견적문의').click();
    expect((await route(page)).inquiry[0].quantity).toBe(Number(value));
    await button(page,'브라우저 뒤로').click();
    await expect(quantity(page)).toHaveValue(value);
  }
});
