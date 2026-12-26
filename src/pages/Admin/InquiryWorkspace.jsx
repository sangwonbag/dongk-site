import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInquiryAccess } from '../../contexts/InquiryAccessContext';
import { fetchQuote, quoteError } from '../../services/inquiryQuoteService';
import { normalizeQuote, quoteTotals } from '../../utils/inquiryQuote';
import { readPublication, publicationError } from '../../utils/quotePublication.mjs';
import InquiryQuote from './InquiryQuote';
import './InquiryWorkspace.css';

const stages = { draft: '작성 중', quoted: '견적 확정', approved: '고객 승인 확인', converted: '주문 전환 완료' };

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
  const [access, setAccess] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const saving = useRef(false);
  const stage = saved?.stage || 'draft';
  const locked = stage === 'converted';
  const issued = stage === 'quoted' || stage === 'approved';
  const changed = edited && JSON.stringify(quote) !== JSON.stringify(normalizeQuote(saved?.quote || { items: inquiry.items }));
  const dirty = changed || date !== (saved?.schedule_date || '') || note !== (saved?.schedule_note || '');
  const amount = quoteTotals(quote).total;
  const total = amount.toLocaleString('ko-KR') + '원';
  const validation = publicationError(quote, amount);
  const accessKey = JSON.stringify([inquiry.id, inquiry.status, saved?.revision, refresh]);
  const publication = access?.key === accessKey ? access.result : null;
  const linked = publication?.linked === true;
  const suspended = issued && inquiry.status !== 'quoted';
  const canConfirm = !locked && (stage === 'draft' || suspended || changed || (stage === 'quoted' && dirty));
  const canDraft = !locked;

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

  // Recheck with the operator's server session after every successful revision.
  // The saved stage alone cannot tell us if a customer can open or pay a quote.
  useEffect(() => {
    if (saved === undefined || locked) return;
    let active = true;
    readPublication(client, inquiry.id).then(result => {
      if (active) setAccess({ key: accessKey, result });
    }).catch(err => {
      if (!active) return;
      setAccess({ key: accessKey, result: { failed: true } });
      if (err.code === '42501') verify();
    });
    return () => { active = false; };
  }, [client, inquiry.id, saved, locked, accessKey, verify]);

  async function save(nextStage, orderKind = '') {
    if (saving.current || busy || saved === undefined) return;
    if (!locked && (!publication || publication.failed) && !(stage === 'draft' && nextStage === 'draft')) return;
    if (orderKind && !window.confirm(total + ' 견적을 ' + (orderKind === 'material' ? '자재' : '시공') +
      ' 주문으로 등록할까요? 등록 후 견적 금액은 잠깁니다.')) return;
    if (nextStage === 'quoted') {
      const problem = publicationError(quote, amount);
      if (problem) { setError(problem); return; }
      if (!linked && !window.confirm((inquiry.name || '고객') + '님의 ' + total +
        ' 견적을 확정할까요?\n현재 연결된 계정이 없습니다. 이후 접수증으로 연결하면 고객이 이 견적을 확인하고 주문할 수 있습니다.')) return;
      if (linked && !window.confirm((inquiry.name || '고객') + '님의 마이페이지에 ' + total +
        ' 견적을 공개할까요?\n품목, 비용, 할인, 부가세와 고객 안내 사항을 확인해 주세요.' +
        (issued && changed ? '\n기존 견적 대신 이 금액을 고객이 다시 확인하게 됩니다.' : ''))) return;
    }
    if (nextStage === 'draft' && issued && linked &&
      !window.confirm('기존 견적의 공개를 중단하고 임시 저장할까요? 다시 확정할 때까지 고객은 주문할 수 없습니다.')) return;
    if (!orderKind && nextStage === 'approved' && stage !== 'approved' &&
      !window.confirm('고객이 ' + total + ' 견적에 동의한 것을 직접 확인하셨나요?')) return;
    saving.current = true;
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
      if (error || !data || data.stage !== nextStage) throw error || new Error();
      setAccess(null);
      setSaved(data);
      setQuote(normalizeQuote(data.quote));
      setDate(data.schedule_date || '');
      setNote(data.schedule_note || '');
      setEdited(false);
      setKind('');
      if (data.stage === 'converted') onStatus('done');
      else if (data.stage !== 'draft') onStatus('quoted');
      else if (inquiry.status === 'quoted') onStatus('checking');
      if (data.stage === 'quoted') setMessage('견적 ' + total + '을 저장했습니다.');
      else if (data.stage === stage && (stage === 'approved' || locked)) setMessage('일정을 저장했습니다.');
      else setMessage(stages[data.stage] + ' 상태로 저장했습니다.');
    } catch (err) {
      setError(quoteError(err));
      if (err.code === '42501') verify();
    } finally {
      saving.current = false;
      setBusy(false);
    }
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
    <div className="inbox-consult iq-publication">
      <label>작업 예정일
        <input type="date" value={date} disabled={busy} onChange={e => { setDate(e.target.value); setMessage(''); }} />
      </label>
      <label>일정 메모 (내부용)
        <textarea rows="2" value={note} disabled={busy} onChange={e => { setNote(e.target.value); setMessage(''); }} />
      </label>
      {issued && changed && <p className="iq-publication-warning">수정한 견적은 다시 확정해야 합니다. 저장 전에는 이전 견적이 유지됩니다.</p>}
      {locked ? <p>일정 변경은 견적서에만 저장됩니다. 주문 일정은 주문 관리에서 변경해 주세요.</p>
        : !publication ? <p role="status">고객 계정 연결 상태 확인 중…</p>
        : publication.failed ? <div className="iq-publication-alert">
          <p role="alert">고객 계정의 견적 공개 상태를 확인하지 못했습니다.</p>
          <button type="button" className="inbox-btn" disabled={busy} onClick={() => setRefresh(n => n + 1)}>공개 상태 다시 확인</button>
        </div> : !linked ? <p className="iq-publication-detail">연결된 고객 계정이 없어 현재 마이페이지에는 공개되지 않습니다. 접수증으로 계정을 연결하면 확정 견적이 표시될 수 있습니다. 필요하면 견적서를 PDF로 전달해 주세요.</p>
        : !issued ? <p className="iq-publication-detail">확정하면 고객이 마이페이지에서 견적을 확인할 수 있습니다. 문자나 이메일은 발송되지 않습니다.</p>
        : publication.available ? <p role="status">고객이 마이페이지에서 견적을 확인하고 주문을 진행할 수 있습니다. 결제 시 기존 사업자 확인 기준이 적용됩니다.</p>
        : <p role="alert">현재 고객의 온라인 주문이 제한되어 있습니다. {publication.reason || '견적 상태를 다시 확인해 주세요.'}</p>}
      {canConfirm && validation && <p className="iq-publication-warning">{validation}</p>}
      <div className="inbox-actions">
        {canDraft &&
          <button type="button" className="inbox-btn" disabled={busy || (issued && (!publication || publication.failed))} onClick={() => save('draft')}>{issued && linked ? '공개 중단 · 임시 저장' : '임시 저장'}</button>}
        {canConfirm && publication && !publication.failed &&
          <button type="button" className="inbox-btn primary" disabled={busy || Boolean(validation)} onClick={() => save('quoted')}>{linked ? '견적 확정 · 고객에게 공개' : '견적 안내로 저장'}</button>}
        {(locked || (stage === 'approved' && !suspended && !changed)) && dirty &&
          <button type="button" className="inbox-btn" disabled={busy || (!locked && (!publication || publication.failed))} onClick={() => save(stage)}>일정 저장</button>}
        {saved?.order_id && <Link className="inbox-btn primary" to={'/admin/orders?highlight=' + saved.order_id}>
          주문 보기 {saved.order_no}</Link>}
      </div>
      {issued && !suspended && !dirty && publication && !publication.failed && <details className="iq-offline-actions">
        <summary>전화·방문으로 승인받은 견적 처리</summary>
        <div className="inbox-actions">
          {stage === 'quoted' ? <button type="button" className="inbox-btn" disabled={busy} onClick={() => save('approved')}>고객 승인 확인</button> : <>
            <select aria-label="주문 종류" value={kind} onChange={e => setKind(e.target.value)} disabled={busy}>
              <option value="">주문 종류 선택</option><option value="material">자재 주문</option><option value="construction">시공 주문</option>
            </select>
            <button type="button" className="inbox-btn primary" disabled={!kind || busy} onClick={() => save('converted', kind)}>주문 전환</button>
          </>}
        </div>
      </details>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </div>;
}
