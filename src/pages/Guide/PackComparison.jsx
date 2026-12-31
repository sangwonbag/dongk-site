import React from 'react';
import { Link } from 'react-router-dom';
import { comparePacks, packInquiry } from '../../data/guidePacks.mjs';

export default function PackComparison({ article, area, setArea }) {
  const example = area === '';
  const rows = comparePacks(article.packCodes, example ? 20 : area);
  const invalid = !rows[0].quantity;
  return (
    <section className="guide-pack" aria-labelledby="pack-title">
      <div className="guide-pack-head">
        <div>
          <h2 id="pack-title">품번별로 몇 박스가 필요할까요?</h2>
          <p role="status">{invalid ? '0.01~1,000평 사이로 입력해 주세요.' :
            (example ? '20평 예시' : Number(area) + '평 기준') + ' · 재단 여유 5%를 더한 뒤 박스 단위로 올림'}</p>
        </div>
        <label>시공 면적 (평)
          <input type="number" inputMode="decimal" min="0.01" max="1000" step="any"
            placeholder="예) 20" value={area} aria-invalid={invalid} onChange={e => setArea(e.target.value)} />
        </label>
      </div>
      <ul>
        {rows.map(row => <li key={row.code}>
          <div className="guide-pack-item">
            <img src={row.thumbnail} width="58" height="58" alt="" loading="lazy" />
            <div>
              <Link to={row.path}>{row.label}</Link>
              <span>{row.thickness} · {row.size} · {row.pieces}장 / {row.coverage}㎡</span>
            </div>
          </div>
          <strong>{row.quantity ? row.quantity + '박스' : '—'}</strong>
          {!invalid && <Link className="guide-pack-quote" to="/estimate/request"
            aria-label={row.code + (example ? ' 품번 문의' : ' ' + row.quantity + '박스 견적 받기')}
            state={packInquiry(row, area, article.quoteTopic)}>{example ? '품번 문의' : '견적 받기'}</Link>}
        </li>)}
      </ul>
      <p>품번을 누르면 포장 규격을 확인할 수 있어요. {example ? '직접 평수를 입력하면 계산한 수량이 견적서에 담겨요.' : '재단 여유는 기둥과 복도, 무늬 방향에 따라 달라질 수 있어요.'}</p>
      <Link to="/guide/decotile-quantity">여유율을 바꿔 다시 계산하기 →</Link>
    </section>
  );
}
