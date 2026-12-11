import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Printer, Trash2 } from 'lucide-react';
import { COMPANY_CONFIG } from '../../data/companyConfig.js';
import { normalizeQuote, quoteTotals } from '../../utils/inquiryQuote.js';
import './InquiryQuote.css';

const fees = [
  ['labor', '시공비'], ['demolition', '철거비'], ['accessories', '부자재비'],
  ['shipping', '운반비'], ['other', '기타 비용'], ['discount', '할인 금액']
];
const itemFields = [
  ['name', '품명'], ['brand', '브랜드'], ['code', '제품번호'], ['spec', '규격']
];
const format = amount => amount.toLocaleString('ko-KR', { maximumFractionDigits: 12 });
const money = value => format(value) + '원';
const taxText = included => included ? '입력 금액에 부가세 포함' : '입력 금액에 부가세 10% 추가';

// While editing, keep the trailing decimal point and caret position intact.
function NumberField({ label, value, onChange, decimal = false }) {
  const [draft, setDraft] = useState(null);
  return (
    <label className="iq-field">
      <span>{label}</span>
      <input type="text" inputMode={decimal ? 'decimal' : 'numeric'} className="iq-number"
        placeholder="0" value={draft ?? (value ? format(value) : '')}
        onFocus={event => {
          setDraft(value ? String(value) : '');
          event.currentTarget.select();
        }}
        onBlur={() => setDraft(null)}
        onChange={event => {
          const raw = event.target.value.replaceAll(',', '').trim();
          if (!(decimal ? /^\d*\.?\d*$/ : /^\d*$/).test(raw)) return;
          const parsed = raw === '.' ? 0 : Number(raw);
          if (!Number.isFinite(parsed) || parsed > Number.MAX_SAFE_INTEGER) return;
          setDraft(raw);
          onChange(parsed);
        }} />
    </label>
  );
}

function ItemEditor({ item, index, amount, update, remove }) {
  const label = '자재 ' + (index + 1);
  return (
    <div className="iq-item" role="group" aria-label={label}>
      <div className="iq-item-detail">
        {itemFields.map(([key, title]) => (
          <label className={'iq-field iq-' + key} key={key}>
            <span>{title}</span>
            <input type="text" value={item[key]} onChange={event => update(key, event.target.value)} />
          </label>
        ))}
        <button type="button" className="iq-remove" aria-label={label + ' 삭제'} onClick={remove}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="iq-item-pricing">
        <NumberField label="수량" value={item.quantity} decimal onChange={value => update('quantity', value)} />
        <label className="iq-field">
          <span>단위</span>
          <input type="text" value={item.unit} placeholder="평, 롤 등" onChange={event => update('unit', event.target.value)} />
        </label>
        <NumberField label="단가 (원)" value={item.unitPrice} onChange={value => update('unitPrice', value)} />
        <div className="iq-line-amount"><span>금액</span><strong>{money(amount)}</strong></div>
      </div>
    </div>
  );
}

function QuotePaper({ customer, quote, totals, issued }) {
  const { phone, fax, ownerName, businessNumber } = COMPANY_CONFIG;
  return (
    <article className="iq-paper" lang="ko">
      <div className="iq-paper-head">
        <h1>견적서</h1>
        <div>
          {customer.reference && <p>견적번호&ensp;{customer.reference}</p>}
          <p>견적일자&ensp;{issued}</p>
          {quote.validUntil && <p>유효기한&ensp;{quote.validUntil}</p>}
        </div>
      </div>
      <div className="iq-paper-info">
        <section>
          <h2>{customer.name} 귀하</h2>
          <p>연락처&ensp;{customer.phone}</p>
          <p>현장 주소&ensp;{customer.address}</p>
        </section>
        <section>
          <h2>(주)동경바닥재</h2>
          <p>등록번호&ensp;{businessNumber}&ensp; 대표&ensp;{ownerName}</p>
          <p>경기도 하남시 서하남로 37</p>
          <p>업태&ensp;도매&ensp; 업종&ensp;도배, 장판</p>
          <p>전화&ensp;{phone}&ensp; 팩스&ensp;{fax}</p>
        </section>
      </div>
      <div className="iq-paper-total">
        <span>총 견적금액</span>
        <strong>{money(totals.total)}</strong>
      </div>
      <div className="iq-paper-caption">
        <span>{taxText(quote.vatIncluded)}</span><span>단위&ensp;원</span>
      </div>
      {quote.items.length > 0 && (
        <table aria-label="자재 상세 내역">
          <colgroup>
            <col style={{ width: '41%' }} /><col style={{ width: '11%' }} />
            <col style={{ width: '10%' }} /><col style={{ width: '18%' }} /><col style={{ width: '20%' }} />
          </colgroup>
          <thead><tr><th>품명 및 규격</th><th>수량</th><th>단위</th><th>단가</th><th>금액</th></tr></thead>
          <tbody>
            {quote.items.map((item, index) => (
              <tr key={index}>
                <td>
                  <strong>{[item.brand, item.name].filter(Boolean).join(' ') || '—'}</strong>
                  <small>{[item.code, item.spec].filter(Boolean).join(' · ')}</small>
                </td>
                <td>{format(item.quantity)}</td><td>{item.unit || '—'}</td>
                <td>{format(item.unitPrice)}</td><td>{format(totals.lineTotals[index])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <dl className="iq-paper-charges">
        {quote.items.length > 0 && <div><dt>자재비 합계</dt><dd>{money(totals.materials)}</dd></div>}
        {fees.map(([key, title]) => {
          const amount = key === 'discount' ? totals.discount : quote[key];
          return amount > 0 && <div key={key}><dt>{title}</dt><dd>{key === 'discount' && '− '}{money(amount)}</dd></div>;
        })}
        <div className="iq-paper-subtotal"><dt>소계</dt><dd>{money(totals.subtotal)}</dd></div>
        <div><dt>부가세</dt><dd>{quote.vatIncluded ? '금액에 포함' : money(totals.vat)}</dd></div>
        <div className="iq-paper-final"><dt>총 견적금액</dt><dd>{money(totals.total)}</dd></div>
      </dl>
      {quote.notes.trim() && <section className="iq-paper-notes"><h2>안내 사항</h2><p>{quote.notes}</p></section>}
    </article>
  );
}

export default function InquiryQuote({ inquiry, quote, onChange, disabled = false, readOnly = false }) {
  const model = normalizeQuote(quote);
  const totals = quoteTotals(model);
  const [paper, setPaper] = useState(null);
  const update = changes => onChange({ ...model, ...changes });
  const updateItem = (index, key, value) => update({
    items: model.items.map((item, i) => i === index ? { ...item, [key]: value } : item)
  });
  const addItem = () => update({
    items: [...model.items, { name: '', brand: '', spec: '', code: '', unit: '', quantity: 1, unitPrice: 0 }]
  });

  useEffect(() => {
    if (!paper) return;
    const close = () => setPaper(null);
    const originalTitle = document.title;
    document.title = '동경바닥재 견적서' + (paper.customer.reference ? ' ' + paper.customer.reference : '');
    document.body.classList.add('iq-printing');
    window.addEventListener('afterprint', close);
    // Some mobile print dialogs do not fire afterprint. Remove the isolated copy
    // on the first interaction with the app once the print dialog is closed.
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', close, true);
    const frame = requestAnimationFrame(() => {
      try { window.print(); } catch { close(); }
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', close);
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', close, true);
      document.body.classList.remove('iq-printing');
      document.title = originalTitle;
    };
  }, [paper]);

  const print = () => {
    const row = inquiry || {};
    const reference = row.reference || row.estimate_no || (row.id ? 'EST-' + String(row.id).slice(0, 8).toUpperCase() : '');
    setPaper({
      customer: {
        reference,
        name: row.customer_name || row.name || '고객님',
        phone: row.phone || row.customer_phone || '—',
        address: [row.address || row.site_address, row.address_detail || row.site_detail_address].filter(Boolean).join(' ') || '—'
      },
      quote: model,
      totals,
      issued: new Date().toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })
    });
  };

  return (
    <section className="iq-quote" aria-label="견적서 작성">
      <div className="iq-toolbar">
        <h3>견적서</h3>
        <button type="button" className="iq-print" disabled={disabled} onClick={print}>
          <Printer size={16} aria-hidden="true" /> 인쇄 / PDF 저장
        </button>
      </div>
      <fieldset disabled={disabled || readOnly} className="iq-editor">
        <div className="iq-materials">
          <div className="iq-heading">
            <h4>자재 내역 <span>{model.items.length}건</span></h4>
            <button type="button" className="iq-add" onClick={addItem}><Plus size={16} aria-hidden="true" /> 자재 추가</button>
          </div>
          {model.items.length === 0 && <p className="iq-empty">자재 없이 시공비와 철거비만 입력할 수도 있습니다.</p>}
          {model.items.map((item, index) => (
            <ItemEditor key={index} item={item} index={index} amount={totals.lineTotals[index]}
              update={(field, value) => updateItem(index, field, value)}
              remove={() => update({ items: model.items.filter((_, i) => i !== index) })} />
          ))}
        </div>
        <h4>추가 비용과 할인 <span>원</span></h4>
        <div className="iq-fees">
          {fees.map(([key, title]) => (
            <NumberField key={key} label={title} value={model[key]} onChange={value => update({ [key]: value })} />
          ))}
        </div>
        {model.discount > totals.discount && <p className="iq-warning" role="status">할인은 자재비와 추가 비용의 합계까지만 적용됩니다.</p>}
        <div className="iq-vat" role="group" aria-label="부가세 계산 방식">
          {[false, true].map(included => (
            <button type="button" key={String(included)} aria-pressed={model.vatIncluded === included}
              onClick={() => update({ vatIncluded: included })}>
              {included ? '부가세 포함' : '부가세 별도 (+10%)'}
            </button>
          ))}
        </div>
        <dl className="iq-totals">
          <div><dt>자재비</dt><dd>{money(totals.materials)}</dd></div>
          <div><dt>추가 비용</dt><dd>{money(totals.extras)}</dd></div>
          {totals.discount > 0 && <div><dt>할인</dt><dd>− {money(totals.discount)}</dd></div>}
          <div><dt>부가세</dt><dd>{model.vatIncluded ? '금액에 포함' : money(totals.vat)}</dd></div>
          <div className="iq-total"><dt>총 견적금액</dt><dd aria-live="polite">{money(totals.total)}</dd></div>
        </dl>
        <div className="iq-customer-notes">
          <label className="iq-field">
            <span>유효기한 (선택)</span>
            <input type="date" value={model.validUntil} onChange={event => update({ validUntil: event.target.value })} />
          </label>
          <label className="iq-field">
            <span>고객에게 보이는 안내 사항</span>
            <textarea rows={2} value={model.notes} placeholder="견적서에 표시할 내용을 입력하세요."
              onChange={event => update({ notes: event.target.value })} />
          </label>
        </div>
      </fieldset>
      {paper && createPortal(<QuotePaper {...paper} />, document.body)}
    </section>
  );
}
