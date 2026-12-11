import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInquiryAccess } from '../../contexts/InquiryAccessContext';
import { fetchQuote, quoteError } from '../../services/inquiryQuoteService';
import { normalizeQuote, quoteTotals } from '../../utils/inquiryQuote';
import InquiryQuote from './InquiryQuote';

const stages = { draft: '작성 중', quoted: '견적 안내', approved: '고객 승인 확인', converted: '주문 전환 완료' };

export default function InquiryWorkspace({ inquiry, onDirty, onStatus, busy, setBusy }) {
  const { client, verify } = useInquiryAccess();
  const [saved, setSaved] = useState(undefined);
  const [retry, setRetry] = useState(0);
  const [quote, setQuote] = useState(() => normalizeQuote({ items: inquiry.items }));
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState('');
  const [edited, setEdited] = useState(false);
  const stage = saved?.stage || 'draft';
  const locked = stage === 'converted';
  const changed = edited && JSON.stringify(quote) !== JSON.stringify(normalizeQuote(saved?.quote || { items: inquiry.items }));
  const dirty = changed || date !== (saved?.schedule_date || '') || note !== (saved?.schedule_note || '');
  const total = quoteTotals(quote).total.toLocaleString('ko-KR') + '원';

  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    let active = true;
    fetchQuote(client, inquiry.id).then(record => {
      if (!active) return;
      setError('');
      setSaved(record);
      if (record) {
        setQuote(normalizeQuote(record.quote));
        setDate(record.schedule_date || '');
        setNote(record.schedule_note || '');
      }
    }).catch(err => {
      if (active) { setError(quoteError(err)); verify(); }
    });
    return () => { active = false; };
  }, [client, inquiry.id, retry, verify]);

  async function save(nextStage, orderKind = '') {
    if (busy || saved === undefined) return;
    if (orderKind && !window.confirm(total + ' 견적을 ' + (orderKind === 'material' ? '자재' : '시공') +
      ' 주문으로 등록할까요? 등록 후 견적 금액은 잠깁니다.')) return;
    if (!orderKind && nextStage === 'approved' && stage !== 'approved' &&
      !window.confirm('고객이 ' + total + ' 견적에 동의한 것을 직접 확인하셨나요?')) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const base = { p_inquiry_id: inquiry.id, p_revision: saved?.revision || 0 };
      const { data, error } = orderKind ?
        await client.rpc('dk_convert_inquiry_quote', { ...base, p_kind: orderKind }) :
        await client.rpc('dk_save_inquiry_quote', {
          ...base, p_quote: normalizeQuote(quote), p_stage: nextStage, p_schedule_date: date || null, p_schedule_note: note
        });
      if (error || !data) throw error || new Error();
      setSaved(data);
      setQuote(normalizeQuote(data.quote));
      setEdited(false);
      setKind('');
      if (data.stage === 'converted') onStatus('done');
      else if (data.stage !== 'draft') onStatus('quoted');
      else if (inquiry.status === 'quoted') onStatus('checking');
      setMessage(stages[data.stage] + ' 상태로 저장했습니다.');
    } catch (err) { setError(quoteError(err)); if (err.code === '42501') verify(); }
    finally { setBusy(false); }
  }

  if (saved === undefined) return error ? <div>
    <p role="alert">{error}</p>
    <button className="inbox-btn" onClick={() => { setError(''); setRetry(n => n + 1); }}>다시 불러오기</button>
  </div> : <p role="status">견적서를 확인하고 있습니다.</p>;
  return <div className="inbox-work">
    <div className="inbox-flex"><b>{stages[stage]} {dirty && '· 저장 전'}</b></div>
    <InquiryQuote inquiry={inquiry} quote={quote} onChange={next => {
      setQuote(next); setEdited(true); setMessage(''); setError('');
    }} disabled={busy} readOnly={locked} />
    <div className="inbox-consult">
      <label>작업 예정일
        <input type="date" value={date} disabled={busy} onChange={e => { setDate(e.target.value); setMessage(''); }} />
      </label>
      <label>일정 메모 (내부용)
        <textarea rows="2" value={note} disabled={busy} onChange={e => { setNote(e.target.value); setMessage(''); }} />
      </label>
      {stage === 'approved' && changed && <p>견적을 변경하면 고객 승인을 다시 확인해야 합니다.</p>}
      {!locked && <p>고객에게 견적서를 직접 전달한 뒤 안내 상태를 기록하세요. 자동 발송되지 않습니다.</p>}
      {locked && <p>일정 변경은 견적서에만 저장됩니다. 주문 일정은 주문 관리에서 변경해 주세요.</p>}
      <div className="inbox-actions">
        {!locked && stage !== 'approved' &&
          <button className="inbox-btn" disabled={busy} onClick={() => save('draft')}>임시 저장</button>}
        {!locked && (stage !== 'approved' || changed) &&
          <button className="inbox-btn primary" disabled={busy} onClick={() => save('quoted')}>견적 안내로 저장</button>}
        {(locked || (stage === 'approved' && !changed)) && dirty &&
          <button className="inbox-btn" disabled={busy} onClick={() => save(stage)}>일정 저장</button>}
        {stage === 'quoted' && !dirty &&
          <button className="inbox-btn" disabled={busy} onClick={() => save('approved')}>고객 승인 확인</button>}
        {stage === 'approved' && !dirty && <>
          <select aria-label="주문 종류" value={kind} onChange={e => setKind(e.target.value)} disabled={busy}>
            <option value="">주문 종류 선택</option><option value="material">자재 주문</option><option value="construction">시공 주문</option>
          </select>
          <button className="inbox-btn primary" disabled={!kind || busy} onClick={() => save('converted', kind)}>주문 전환</button>
        </>}
        {saved?.order_id && <Link className="inbox-btn primary" to={'/admin/orders?highlight=' + saved.order_id}>
          주문 보기 {saved.order_no}</Link>}
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </div>;
}
