import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, MailCheck, ShieldCheck } from 'lucide-react';
import SEO from '../../components/seo/SEO';
import { takeOperatorLink } from '../../lib/operatorRecoveryLink';
import {
  changeOperatorPassword, finishOperatorRecovery, openOperatorRecovery, operatorPasswordError,
  passwordIssue, releaseTemporary, sendOperatorReset
} from '../../services/operatorPassword';
import './OperatorPassword.css';

export function PasswordForm({ operator, recovery, onComplete, onCancel }) {
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const inputType = show ? 'text' : 'password';

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const current = fields.get('current');
    const next = fields.get('newPassword');
    const issue = passwordIssue(next, fields.get('confirm'), current);
    if (issue) { setError(issue); return; }

    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      if (operator) await changeOperatorPassword(operator, current, next);
      else await finishOperatorRecovery(recovery, next);
      form.reset();
      onComplete();
    } catch (err) {
      setError(operatorPasswordError(err));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return <form className="op-fields" onSubmit={submit}>
    {operator && <label>현재 비밀번호
      <input name="current" type={inputType} autoComplete="current-password" disabled={saving} required />
    </label>}
    <label>새 비밀번호
      <input name="newPassword" type={inputType} autoComplete="new-password" disabled={saving}
        aria-describedby="op-password-guide" required />
    </label>
    <p id="op-password-guide" className="op-guide">6자 이상 입력하세요. 다른 계정과 겹치지 않는 긴 비밀번호를 권장합니다.</p>
    <label>새 비밀번호 확인
      <input name="confirm" type={inputType} autoComplete="new-password" disabled={saving} required />
    </label>
    <label className="op-show"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} />비밀번호 표시</label>
    {error && <p role="alert">{error}</p>}
    <div className="op-buttons">
      {onCancel && <button type="button" className="op-cancel" disabled={saving} onClick={onCancel}>취소</button>}
      <button className="op-submit" type="submit" disabled={saving}>{saving ? '저장 중…' : '비밀번호 저장'}</button>
    </div>
  </form>;
}

function RequestReset({ initialError }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const pending = useRef(false);

  async function send(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    const form = event.currentTarget;
    const email = new FormData(form).get('email');
    setBusy(true);
    setError('');
    try {
      await sendOperatorReset(email, window.location.origin);
      form.reset();
      setSent(true);
    } catch (err) { setError(operatorPasswordError(err)); }
    finally { setBusy(false); pending.current = false; }
  }

  if (sent) return <>
    <MailCheck size={32} />
    <h1 role="status">메일함을 확인해 주세요.</h1>
    <p>등록된 계정이면 비밀번호 재설정 링크가 발송됩니다. 메일이 보이지 않으면 스팸함도 확인해 주세요.</p>
    <button type="button" className="op-text" onClick={() => setSent(false)}>이메일 다시 입력</button>
  </>;

  return <>
    <KeyRound size={30} />
    <h1>관리자 비밀번호 재설정</h1>
    <p>통합관리 계정에 등록된 이메일로 비밀번호 재설정 링크를 받으세요.</p>
    <form className="op-fields" onSubmit={send}>
      <label>관리자 이메일<input name="email" type="email" autoComplete="email" required disabled={busy} /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="op-submit">{busy ? '메일 요청 중…' : '재설정 메일 받기'}</button>
    </form>
  </>;
}

export default function OperatorPassword() {
  const [step, setStep] = useState('checking');
  const [error, setError] = useState('');
  const [recovery, setRecovery] = useState(null);
  const temporary = useRef(null);

  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, behavior: 'instant' });
    // Only the mounted instance may consume the one-time redirect.
    queueMicrotask(async () => {
      if (!active) return;
      const link = takeOperatorLink();
      if (!link || !Object.keys(link).length) { setStep('request'); return; }
      try {
        const verified = await openOperatorRecovery(link);
        if (!active) { await releaseTemporary(verified.client); return; }
        temporary.current = verified.client;
        setRecovery(verified);
        setStep('reset');
      } catch (err) {
        if (active) { setError(operatorPasswordError(err)); setStep('request'); }
      }
    });
    return () => {
      active = false;
      releaseTemporary(temporary.current);
      temporary.current = null;
    };
  }, []);

  const complete = () => {
    releaseTemporary(temporary.current);
    temporary.current = null;
    setRecovery(null);
    setStep('done');
  };

  return <main className="op-shell">
    <SEO title="관리자 비밀번호 재설정 | 동경바닥재" noindex={true} />
    <div className="op-container">
      <div className="op-brand">동경바닥재 <span>통합관리</span></div>
      <section className="op-card">
        {step === 'checking' && <p role="status">인증 정보를 확인하고 있습니다.</p>}
        {step === 'request' && <RequestReset initialError={error} />}
        {step === 'reset' && <>
          <ShieldCheck size={30} />
          <h1>새 비밀번호 설정</h1>
          <p>{recovery?.email} 계정의 통합관리 비밀번호를 설정합니다.</p>
          <PasswordForm recovery={recovery} onComplete={complete} />
        </>}
        {step === 'done' && <>
          <CheckCircle2 size={32} />
          <h1 role="status">비밀번호를 변경했습니다.</h1>
          <p>사이트 로그인에서 관리자 이메일과 새 비밀번호로 로그인해 주세요.</p>
        </>}
      </section>
      <Link to="/admin/inquiries" className="op-back"><ArrowLeft size={16} />견적문의 관리로 돌아가기</Link>
    </div>
  </main>;
}
