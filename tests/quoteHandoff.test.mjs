import assert from 'node:assert/strict';
import test from 'node:test';
import { afterMeasurementChange, tileBoxArea, tileQuote, guideQuote, quoteArea } from '../src/utils/quoteHandoff.mjs';
import { seedQuoteItems, quotePayloadItems } from '../src/utils/quickOrder.mjs';
import { buildInquiryRow } from '../src/utils/inquiryInbox.js';
import { getItemUnitPrice, catalogSupplyPrice } from '../src/utils/orderPricing.mjs';

const product = { id:'kcc-pro', name:'센스레이', code:'B3182J', category:'데코타일', brand:'KCC', unit:'BOX' };
test('use explicit SKU packaging and only the selected size, never counts or line defaults', () => {
  for (const [catalogPacking, area, boxes] of [
    ['6매/박스 (2.51㎡)', 2.51, 28], ['6매/박스 (2.16㎡)',2.16,33], ['16pcs / 3.34㎡',3.34,21],
  ]) {
    const actual = tileBoxArea({...product, catalogPacking, specs:{area:'3.31㎡'}});
    assert.equal(actual,area);
    assert.equal(tileQuote('20',actual,'5').boxes,boxes);
  }
  assert.equal(tileBoxArea({...product, specs:{packing:'6매/박스 (2.51㎡)'}}, {package:'9매 · 3.24 m²'}),3.24);
  assert.equal(tileBoxArea({...product, specs:{packing:'6매/박스 (2.51㎡)'}}, {label:'600각'}),null);
  for (const packing of ['20매/박스', '600×600mm','3.2㎡ 또는 3.3㎡','-3.4㎡','']) {
    assert.equal(tileBoxArea({...product,specs:{packing}}),null);
  }
  assert.equal(tileBoxArea({category:'벽지',specs:{packing:'15㎡'}}),null);
});
test('invalid areas never generate quote quantities or a default order', () => {
  for (const n of ['',0,-1,'10평',Infinity]) assert.equal(tileQuote(n,2.51,5),null);
  assert.equal(tileQuote(20,null,5),null);
  assert.equal(tileQuote(20,2.51,101),null);
  assert.equal(quoteArea('1001'),'');
  assert.equal(quoteArea('24.5'),'24.5');
  assert.deepEqual(guideQuote('unknown'),{});
  assert.match(guideQuote('vinyl-thickness').requestMemo,/장판 두께/);
});
test('the quote retains item, unit, quantity, scope and entered area, and excludes prices', () => {
  const { boxes, state } = tileQuote(20,2.51,5);
  const quoteItems = seedQuoteItems({quoteItems:[{...product, quantity:boxes, price:8000, selectedSize:'옵션A'}]},[]);
  for (const work_type of ['자재만 구매','시공']) {
    const row=buildInquiryRow({work_type,area_pyeong:state.areaPyeong,request_memo:state.requestMemo,selected_items:quotePayloadItems(quoteItems)});
    const d=row.request_details;
    assert.equal(d.work_type,work_type);
    assert.equal(d.area_pyeong,20);
    assert.match(d.request_memo,/2.51㎡.*5%.*28박스/);
    assert.deepEqual(d.selected_items,[{name:'센스레이',brand:'KCC',code:'B3182J',spec:'옵션A',quantity:28,unit:'BOX'}]);
  }
});
test('a decimal-formatted catalog amount is not multiplied by 100 during checkout',()=>{
  assert.equal(catalogSupplyPrice('27,000.00'),27000);
  assert.equal(getItemUnitPrice({...product,price:catalogSupplyPrice('27000.00')}),29700);
  for (const invalid of ['27,00','문의','27,000~30,000','-27000','0']) assert.equal(catalogSupplyPrice(invalid),0);
});

test('edits clear stale auto-generated quantities without erasing a customer note', () => {
  const {state} = tileQuote(20,2.51,5);
  assert.equal(afterMeasurementChange(state,state.requestMemo),'데코타일 수량 검토 요청');
  assert.equal(afterMeasurementChange(state,'수량 확인 후 전화주세요'),'수량 확인 후 전화주세요');
  assert.equal(afterMeasurementChange(null,'품번 문의'),'품번 문의');
});
