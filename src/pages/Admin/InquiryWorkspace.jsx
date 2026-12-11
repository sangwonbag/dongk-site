import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { closeQuoteSession, connectQuote, quoteError } from '../../services/inquiryQuoteService';
import { normalizeQuote, quoteTotals } from '../../utils/inquiryQuote';
import InquiryQuote from './InquiryQuote';

const stages = { draft: '작성 중', quoted: '견적 안내', approved: '고객 승인 확인', converted: '주문 전환 완료' };

function OperatorLogin({ onConnect, busy }) {
  return <form className="inbox-login" onSubmit={e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onConnect({ email: data.get('email').trim(), password: data.get('password') });
    e.currentTarget.reset();
  }}>
    <h3>견적서 저장 및 주문 전환</h3>
    <p>기존 견적서를 불러오거나 저장하려면 통합관리 관리자 계정으로 인증해 주세요.</p>
    <label>이메일<input name="email" type="email" autoComplete="username" required /></label>
    <label>비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
    <button className="inbox-btn primary" disabled={busy}>관리자 인증</button>
  </form>;
}

export default function InquiryWorkspace({ inquiry, onDirty, onStatus, busy, setBusy }) {
  const [connection, setConnection] = useState(undefined);
  const [quote, setQuote] = useState(() => normalizeQuote({ items: inquiry.items }));
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState('');
  const [edited, setEdited] = useState(false);
  const saved = connection?.record;
  const stage = saved?.stage || 'draft';
  const locked = stage === 'converted';
  const changed = edited && JSON.stringify(quote) !== JSON.stringify(normalizeQuote(saved?.quote || { items: inquiry.items }));
  const dirty = changed || date !== (saved?.schedule_date || '') || note !== (saved?.schedule_note || '');
  const total = quoteTotals(quote).total.toLocaleString('ko-KR') + '원';

  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    let active = true;
    connectQuote(inquiry.id).then(result => {
      if (!active) return;
      setConnection(result);
      if (result?.record) {
        setQuote(normalizeQuote(result.record.quote));
        setDate(result.record.schedule_date || '');
        setNote(result.record.schedule_note || '');
      }
    }).catch(err => {
      if (active) { setError(quoteError(err)); setConnection(null); }
    });
    return () => { active = false; };
  }, [inquiry.id]);

  async function connect(credentials) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await connectQuote(inquiry.id, credentials);
      if (result.record) {
        if (changed) window.alert('이미 저장된 견적서가 있습니다. 저장된 견적서를 불러옵니다.');
        setQuote(normalizeQuote(result.record.quote));
        setDate(result.record.schedule_date || '');
        setNote(result.record.schedule_note || '');
        setEdited(false);
      }
      setConnection(result);
    } catch (err) { setError(quoteError(err)); }
    finally { setBusy(false); }
  }

  async function save(nextStage, orderKind = '') {
    if (busy || !connection) return;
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
        await connection.client.rpc('dk_convert_inquiry_quote', { ...base, p_kind: orderKind }) :
        await connection.client.rpc('dk_save_inquiry_quote', {
          ...base, p_quote: normalizeQuote(quote), p_stage: nextStage, p_schedule_date: date || null, p_schedule_note: note
        });
      if (error || !data) throw error || new Error();
      setConnection({ ...connection, record: data });
      setQuote(normalizeQuote(data.quote));
      setEdited(false);
      setKind('');
      if (data.stage === 'converted') onStatus('done');
      else if (data.stage !== 'draft') onStatus('quoted');
      else if (inquiry.status === 'quoted') onStatus('checking');
      setMessage(stages[data.stage] + ' 상태로 저장했습니다.');
    } catch (err) { setError(quoteError(err)); }
    finally { setBusy(false); }
  }

  if (connection === undefined) return <p role="status">견적서를 확인하고 있습니다.</p>;
  return <div className="inbox-work">
    {connection ? <div className="inbox-flex">
      <b>{stages[stage]} {dirty && '· 저장 전'}</b>
      {connection.separateSession &&
        <button className="inbox-btn" disabled={busy || dirty} onClick={async () => {
          await closeQuoteSession();
          setConnection(null); setMessage(''); setError(''); setDate(''); setNote('');
          setQuote(normalizeQuote({ items: inquiry.items }));
        }}>인증 해제</button>}
    </div> : <>
      <p className="inbox-tip">접수 자재로 견적서를 작성해 바로 인쇄할 수 있습니다. 저장된 견적서를 보려면 먼저 인증해 주세요.</p>
      <OperatorLogin onConnect={connect} busy={busy} />
      {error && <p role="alert">{error}</p>}
    </>}
    <InquiryQuote inquiry={inquiry} quote={quote} onChange={next => {
      setQuote(next); setEdited(true); setMessage(''); setError('');
    }} disabled={busy} readOnly={locked} />
    {connection && <div className="inbox-consult">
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
    </div>}
  </div>;
}
