import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Mail, Phone, RefreshCw, Search, ShieldCheck, KeyRound, X } from 'lucide-react';
import MainLayout from '../../components/layout/MainLayout';
import { useInquiryAccess } from '../../contexts/InquiryAccessContext';
import { filterInquiries, findInquiry, itemLabel, readInquiry, statuses } from '../../utils/inquiryInbox';
import { PasswordForm } from './OperatorPassword';
import InquiryWorkspace from './InquiryWorkspace';
import './Inquiries.css';

const notify = () => window.dispatchEvent(new Event('dk-inquiries-updated'));
const columns = 'id,name,customer_name,phone,email,address,area,inquiry_type,message,request_details,full_transcript,status,admin_memo,is_read,created_at,updated_at';

async function loadInbox(client) {
  const rows = new Map();
  let offset = 0;
  while (true) {
    const { data, count, error } = await client.from('inquiries').select(columns, { count: 'exact' })
      .order('created_at', { ascending: false }).order('id').range(offset, offset + 499);
    if (error) throw error;
    data.forEach(row => rows.set(row.id, row));
    offset += data.length;
    if (!data.length || offset >= (count ?? offset)) return [...rows.values()];
  }
}

function Status({ row }) {
  return <span className={'inbox-status is-' + row.status}>{statuses[row.status] || row.status || '미분류'}</span>;
}

function RequestInfo({ row }) {
  const fields = [
    ['현장 주소', row.address], ['작업 유형', row.work], ['현장', [row.site, row.area].filter(Boolean).join(' · ')],
    ['희망일', row.date], ['상담 방법', row.contact], ['부자재', row.accessories]
  ];
  return <>
    <dl className="inbox-summary">
      {fields.filter(([, value]) => value).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {row.items.length > 0 && <section className="inbox-products">
      <h3>선택 자재 <span>{row.items.length}개</span></h3>
      {row.items.map((item, index) => <div key={index}>
        <div><b>{itemLabel(item) || '품명 미입력'}</b>{item.spec && <small>{item.spec}</small>}</div>
        <strong>{item.quantity || '수량 미입력'}{item.quantity ? item.unit : ''}</strong>
      </div>)}
    </section>}
    {row.memo && <section><h3>고객 요청사항</h3><p className="inbox-text">{row.memo}</p></section>}
    {row.message && row.message !== row.memo &&
      <details><summary>접수 원문 보기</summary><p className="inbox-text">{row.message}</p></details>}
    {row.transcript && <details><summary>상담 대화 보기</summary><p className="inbox-text">{row.transcript}</p></details>}
  </>;
}

function InquiryPanel({ row, onClose, onUpdate }) {
  const { client, verify } = useInquiryAccess();
  const [memo, setMemo] = useState(row.admin_memo || '');
  const [status, setStatus] = useState(row.status);
  const [tab, setTab] = useState('request');
  const [visited, setVisited] = useState(false);
  const [quoteDirty, setQuoteDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const panel = useRef(null);
  const readStarted = useRef(false);
  const dirty = memo !== (row.admin_memo || '') || status !== row.status;
  const close = () => {
    if (!busy && (!(dirty || quoteDirty) || window.confirm('저장하지 않은 내용이 있습니다. 닫을까요?'))) onClose();
  };

  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus?.({ preventScroll: true }); };
  }, []);

  useEffect(() => {
    if (row.is_read === true || readStarted.current) return;
    readStarted.current = true;
    client.from('inquiries').update({ is_read: true }).eq('id', row.id).select('id,is_read,updated_at').single()
      .then(({ data, error }) => {
        if (error) {
          setError('읽음 상태를 반영하지 못했습니다. 새로고침 후 확인해 주세요.');
          verify();
        }
        else onUpdate(data);
      });
  }, [row.id, row.is_read, onUpdate, client, verify]);

  const handleKeys = e => {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const focusable = [...panel.current.querySelectorAll('button, a, input, textarea, select, summary')]
      .filter(el => !el.disabled && el.getClientRects().length > 0);
    const target = e.shiftKey ? focusable[0] : focusable.at(-1);
    if (e.target === target || (e.shiftKey && e.target === panel.current)) {
      e.preventDefault();
      (e.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
    }
  };

  async function changeRequest() {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const source = client.from('inquiries');
      let query = source.update({
        admin_memo: memo, status, updated_at: new Date().toISOString(), is_read: true
      }).eq('id', row.id).eq('status', row.status);
      if (row.updated_at) query = query.eq('updated_at', row.updated_at);
      const { data, error } = await query.select(columns).single();
      if (error || !data) throw error;
      onUpdate(data);
      setNote('상담 내용을 저장했습니다.');
    } catch {
      verify();
      setError('변경하지 못했습니다. 다른 관리자가 수정했거나 권한이 없을 수 있습니다. 새로고침 후 확인해 주세요.');
    } finally { setBusy(false); }
  }

  function switchTab(next) {
    if (busy || next === tab) return;
    if (next === 'quote' && dirty) {
      setError('상담 내용을 먼저 저장해 주세요.');
      panel.current.querySelector('.inbox-consult').scrollIntoView({ block: 'end' });
      return;
    }
    if (next === 'quote') setVisited(true);
    setTab(next);
    panel.current.querySelector('.inbox-scroll').scrollTop = 0;
  }

  return createPortal(
    <div className="inbox-shade" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="inbox-name" ref={panel} tabIndex={-1}
        className="inbox-panel" onKeyDown={handleKeys}>
        <header>
          <div className="inbox-flex">
            <small>{row.reference} · {row.received}</small>
            <button type="button" aria-label="닫기" onClick={close} disabled={busy}><X size={23} /></button>
          </div>
          <div className="inbox-person"><h2 id="inbox-name">{row.name}</h2><Status row={row} /></div>
          <div className="inbox-contact">
            {row.phone && <a href={'tel:' + row.phone.replace(/[^\d+]/g, '')}><Phone size={15} />{row.phone}</a>}
            {row.email && <a href={'mailto:' + row.email}><Mail size={15} />{row.email}</a>}
          </div>
        </header>
        <div className="inbox-tabs">
          <button aria-pressed={tab === 'request'} onClick={() => switchTab('request')}>접수 내용 · 상담</button>
          <button aria-pressed={tab === 'quote'} onClick={() => switchTab('quote')}>견적서 · 주문 전환</button>
        </div>
        <div className="inbox-scroll">
          <div hidden={tab !== 'request'}>
            <RequestInfo row={row} />
            <div className="inbox-consult">
              <label>상담 상태
                <select value={status} onChange={e => { setStatus(e.target.value); setNote(''); }} disabled={busy}>
                  {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label>관리자 메모
                <textarea rows="4" value={memo} placeholder="통화 내용이나 다음 상담 일정을 기록하세요."
                  onChange={e => { setMemo(e.target.value); setNote(''); }} disabled={busy} />
              </label>
              {note && <p role="status">{note}</p>}
              {error && <p role="alert">{error}</p>}
              <div className="inbox-flex">
                <button className="inbox-btn" onClick={() => switchTab('quote')} disabled={busy}>견적서 작성</button>
                <button className="inbox-btn primary" disabled={busy || !dirty} onClick={() => changeRequest()}>상담 내용 저장</button>
              </div>
            </div>
          </div>
          {visited && <div hidden={tab !== 'quote'}>
            <InquiryWorkspace inquiry={row} onDirty={setQuoteDirty} busy={busy} setBusy={setBusy}
              onStatus={async value => {
                setStatus(value);
                onUpdate({ id: row.id, status: value });
                const { data } = await client.from('inquiries').select('id,updated_at').eq('id', row.id).single();
                if (data) onUpdate(data);
              }} />
          </div>}
        </div>
      </div>
    </div>, document.body
  );
}

export default function Inquiries() {
  const { client, checking, error, verify, disconnect } = useInquiryAccess();
  const [changed, setChanged] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [client]);
  if (client && editing) return <MainLayout>
    <div className="inbox-page">
      <section className="op-card op-edit">
        <KeyRound size={30} />
        <h2>통합관리 비밀번호 변경</h2>
        <p>변경 후 견적문의 관리에서 새 비밀번호로 다시 인증해 주세요.</p>
        <PasswordForm operator={client} onCancel={() => setEditing(false)} onComplete={() => {
          setChanged(true);
          setEditing(false);
          disconnect();
        }} />
      </section>
    </div>
  </MainLayout>;
  if (client) return <VerifiedInbox onEdit={() => {
    setEditing(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }} />;
  return <MainLayout>
    <div className="inbox-page inbox-gate">
      <Link to="/admin" className="inbox-back"><ArrowLeft size={16} /> 관리자 홈</Link>
      <form className="inbox-login" onSubmit={event => {
        event.preventDefault();
        if (checking) return;
        const form = event.currentTarget;
        const fields = new FormData(form);
        setChanged(false);
        setEditing(false);
        verify({ email: fields.get('email').trim(), password: fields.get('password') });
        form.elements.password.value = '';
      }}>
        <ShieldCheck size={30} aria-hidden="true" />
        <h1>견적문의 관리</h1>
        {changed && <p role="status">비밀번호를 변경했습니다. 새 비밀번호로 인증해 주세요.</p>}
        <p>고객 정보 보호를 위해 통합관리 관리자 계정으로 인증해 주세요. 인증하면 이 탭에서 문의와 견적서를 함께 확인할 수 있습니다.</p>
        <label>이메일<input type="email" name="email" autoComplete="username" required disabled={checking} /></label>
        <label>비밀번호<input type="password" name="password" autoComplete="current-password" required disabled={checking} /></label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="inbox-btn primary" disabled={checking}>{checking ? '인증 확인 중…' : '관리자 인증'}</button>
        <Link className="inbox-forgot" to="/operator/password">비밀번호 재설정</Link>
      </form>
    </div>
  </MainLayout>;
}

// Unmounting the entire inbox on sign-out clears rows, the open request and printable data.
function VerifiedInbox({ onEdit }) {
  const { client, disconnect, verify } = useInquiryAccess();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(50);
  const sequence = useRef(0);
  const id = params.get('id') || params.get('highlight');
  const status = Object.hasOwn(statuses, params.get('status')) ? params.get('status') : '';
  const unread = params.get('unread') === '1';

  const reload = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true);
    setError(false);
    try {
      const items = await loadInbox(client);
      if (current === sequence.current) setRows(items);
    } catch {
      if (current === sequence.current) {
        setRows([]);
        setError(true);
        verify();
      }
    } finally { if (current === sequence.current) setLoading(false); }
  }, [client, verify]);

  // A new mail link can point to a request that arrived after this page loaded.
  const needsRow = Boolean(id && !findInquiry(rows, id));
  const arrivals = useRef(false);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => {
    if ((needsRow && rows.length) || (!id && arrivals.current)) {
      arrivals.current = false;
      reload();
    }
    const refresh = () => {
      if (id) arrivals.current = true;
      else reload();
    };
    window.addEventListener('dk-inquiry-arrived', refresh);
    return () => window.removeEventListener('dk-inquiry-arrived', refresh);
  }, [reload, id, needsRow, rows.length]);
  const update = useCallback(data => {
    setRows(prev => prev.map(row => row.id === data.id ? { ...row, ...data } : row));
    notify();
  }, []);
  const inbox = useMemo(() => rows.map(readInquiry), [rows]);
  const types = [...new Set(inbox.map(row => row.type))];
  const selected = findInquiry(inbox, id);
  const results = filterInquiries(inbox, { status, search, unread, type });

  function changeParams(changes) {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    setParams(next, { replace: true });
    if (!Object.hasOwn(changes, 'id')) setLimit(50);
  }
  const clear = () => { setSearch(''); setType(''); changeParams({ status: '', unread: '' }); };
  const close = () => changeParams({ id: '', highlight: '' });

  return <MainLayout>
    <div className="inbox-page">
      <div className="inbox-flex">
        <Link to="/admin" className="inbox-back"><ArrowLeft size={16} /> 관리자 홈</Link>
        <div className="op-actions">
          <button type="button" className="inbox-release" onClick={onEdit}><KeyRound size={16} /> 비밀번호 변경</button>
          <button type="button" className="inbox-release" onClick={disconnect}><ShieldCheck size={16} /> 인증 해제</button>
        </div>
      </div>
      <div className="inbox-flex inbox-title">
        <h1>견적문의 관리 <span>{inbox.length}건</span></h1>
        <button onClick={reload} disabled={loading} className="inbox-btn"><RefreshCw size={15} /> 새로고침</button>
      </div>
      <div className="inbox-tools">
        <label className="inbox-search">
          <Search size={20} />
          <input type="search" aria-label="문의 검색" placeholder="고객명, 연락처, 주소, 자재번호, 접수번호 검색"
            value={search} onChange={e => { setSearch(e.target.value); setLimit(50); }} />
        </label>
        {types.length > 1 && <select value={type} aria-label="문의 유형" onChange={e => { setType(e.target.value); setLimit(50); }}>
          <option value="">모든 문의</option>{types.map(t => <option key={t}>{t}</option>)}
        </select>}
        <button aria-pressed={unread} onClick={() => changeParams({ unread: unread ? '' : '1' })} className="inbox-btn">
          <Mail size={16} /> 미확인 {inbox.filter(r => r.is_read !== true).length}
        </button>
      </div>
      <div className="inbox-filters" aria-label="상담 상태 필터">
        {Object.entries({ '': '전체', ...statuses }).map(([key, label]) =>
          <button key={key} aria-pressed={status === key && (key !== '' || !unread)}
            onClick={() => key ? changeParams({ status: key }) : clear()}>
            {label} <span>{inbox.filter(r => !key || r.status === key).length}</span>
          </button>)}
      </div>
      {error && <p role="alert">문의를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</p>}
      {id && !selected && !loading && !error &&
        <p role="alert">연결된 문의를 찾을 수 없습니다. <button onClick={close}>목록으로</button></p>}
      {(search || status || unread || type) && <div className="inbox-result">
        <span>검색 결과 <b>{results.length}건</b></span><button onClick={clear}>필터 초기화</button>
      </div>}
      <div className="inbox-list" aria-busy={loading}>
        <div className="inbox-row inbox-cols" aria-hidden="true">
          <span>접수일 · 번호</span><span>고객 · 연락처</span><span>현장 · 작업 내용</span><span>요청 자재 · 문의 내용</span><span>상태</span>
        </div>
        {results.slice(0, limit).map(row => <button className="inbox-row" key={row.id}
          onClick={() => changeParams({ id: row.id, highlight: '' })}>
          <span className="inbox-received">{row.received}<small>{row.reference}</small></span>
          <span className="inbox-customer"><b>{row.is_read !== true && <i aria-label="미확인" />}{row.name}</b>
            <small>{row.phone || row.email || '연락처 없음'}</small></span>
          <span className="inbox-site"><b>{row.address || row.type}</b>
            <small>{[row.work, row.site, row.area].filter(Boolean).join(' · ') || row.type}</small></span>
          <span className="inbox-item">{row.items.length ?
            <><b>{itemLabel(row.items[0])}{row.items.length > 1 && ' 외 ' + (row.items.length - 1) + '개'}</b>
              <small>{row.items[0].spec || [row.items[0].quantity, row.items[0].unit].join('') || row.accessories}</small></> :
            row.memo || row.accessories || row.contact || row.type}</span>
          <Status row={row} /><ChevronRight size={16} />
        </button>)}
        {!results.length && !error && <p className="inbox-empty" role="status">
          {loading ? '문의를 불러오고 있습니다.' : inbox.length ? '조건에 맞는 문의가 없습니다.' : '접수된 문의가 없습니다.'}
        </p>}
      </div>
      {limit < results.length && <button className="inbox-btn inbox-more" onClick={() => setLimit(n => n + 50)}>더 보기</button>}
      {selected && <InquiryPanel key={selected.id} row={selected} onClose={close} onUpdate={update} />}
    </div>
  </MainLayout>;
}
