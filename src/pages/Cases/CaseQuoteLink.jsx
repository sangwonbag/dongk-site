import React from 'react';
import { Link } from 'react-router-dom';
import { resolveCaseMaterialLinks } from '../../utils/caseMaterialUtils';

export default function CaseQuoteLink({ item, title, materialLinks, compact = false }) {
  if (!item || item.is_published === false) return null;

  // Reference the example without assuming that the visitor chose a SKU or quantity.
  const links = materialLinks ?? resolveCaseMaterialLinks(item);
  const summary = String(item.material_summary || item.products?.name || '').trim();
  const codes = new Set([item.products?.product_code, ...links.map(link => link.code)]);
  const missingCodes = [...codes].filter(code => code && !summary.toUpperCase().includes(String(code).toUpperCase()));
  const materials = [summary, ...missingCodes].filter(Boolean).join(' / ');
  const label = compact ? '견적 문의' : '이 사례로 시공 견적 문의';
  const requestMemo = [
    `참고 시공사례: ${title}`,
    materials && `사용 자재: ${materials}`,
    '이 사례와 비슷하게 시공하려면 비용이 얼마나 들까요?'
  ].filter(Boolean).join('\n');

  return (
    <Link
      className="case-quote-link"
      to="/estimate/request"
      state={{ workType: '시공', requestMemo }}
      aria-label={`${label} · ${title}`}
    >
      {label}
    </Link>
  );
}
