import React from 'react';
import { importedProductFacts } from '../../utils/importedCatalog.mjs';

export default function ImportedProductDetails({ product, compact = false }) {
  const facts = importedProductFacts(product);
  const rows = [['두께', facts.thickness], ['규격', facts.size], ['판매 단위', facts.unit]];
  if (compact) return <div className="quick-tech-specs" data-testid="imported-product-specs">
    {rows.map(([label, value]) => <div className="tech-spec-item" key={label}>
      <span className="tech-label">{label}</span><span className="tech-value">{value}</span>
    </div>)}
  </div>;
  return <section className="detail-doc-section" data-testid="imported-product-details">
    <h2 className="doc-section-title">상품 정보</h2>
    <div className="doc-accent-bar" />
    <div className="spec-table-frame"><table className="tech-spec-table"><tbody>
      {[['상품명', facts.name], ['상품코드', facts.code], ['브랜드', facts.brand], ['분류', facts.category], ...rows]
        .map(([label, value]) => <tr key={label}><th>{label}</th><td>{value || '상담 확인 필요'}</td></tr>)}
    </tbody></table></div>
    <p className="doc-section-helper">{facts.description || '제품 상세 규격, 이미지 및 공급 가능 여부는 상담을 통해 확인해 주세요.'}</p>
  </section>;
}
