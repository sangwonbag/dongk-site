import React, { useState } from 'react';
import { tileQuote } from '../../utils/quoteHandoff.mjs';
import { MAX_QUOTE_QUANTITY } from '../../utils/quickOrder.mjs';

export default function TileBoxPicker({ coverage, onApply, applied }) {
  const [area, setArea] = useState('');
  const [waste, setWaste] = useState('5');
  const estimate = tileQuote(area, coverage, waste);
  const valid = estimate && Number(area) <= 1000 && estimate.boxes <= MAX_QUOTE_QUANTITY;
  const chosen = valid && applied?.requestMemo === estimate.state.requestMemo;
  return (
    <details className="dk-box-picker">
      <summary>평수로 박스 수 계산하기 · 1박스 {coverage}㎡</summary>
      <div className="dk-box-fields">
        <label>시공 면적 (평)
          <input type="number" inputMode="decimal" min="0.01" max="1000" step="any"
            placeholder="예) 20" value={area} onChange={e => setArea(e.target.value)} />
        </label>
        <label>재단 여유율 (%)
          <input type="number" inputMode="decimal" min="0" max="100" step="any"
            value={waste} onChange={e => setWaste(e.target.value)} />
        </label>
      </div>
      <p role="status">{valid ? '예상 ' + estimate.boxes + '박스 · 현장 모양과 재단에 따라 달라져요.'
        : '면적 0.01~1,000평과 여유율 0~100%를 입력하세요.'}</p>
      {valid && <button type="button" className="dk-box-apply" disabled={chosen}
        onClick={() => onApply(estimate)}>{estimate.boxes}박스 {chosen ? '적용됨' : '수량에 적용'}</button>}
    </details>
  );
}
