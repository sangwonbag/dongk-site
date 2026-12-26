import React, { useRef, useState } from "react";
import { mayOrder, submitCertificate } from "./businessVerification";

export default function BusinessOrderVerification({ userId, gate, onRefresh, loading, failed, customerLoginRequired, operator, onSignIn }) {
  const file = useRef(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!userId || gate?.mode === "disabled") return null;
  if (loading) return <p role="status">사업자등록증 제출 상태 확인 중…</p>;
  if (mayOrder(gate)) return <p role="status">사업자등록증 확인 완료. 주문할 수 있습니다.</p>;
  if (failed || !gate) return (
    <div className="checkout-verification-notice" role="alert">
      <strong>{operator ? "관리자 업무 계정은 고객 주문을 접수할 수 없어요." : customerLoginRequired ? "고객 계정의 로그인 확인이 필요해요." : "사업자등록증 확인 상태를 불러오지 못했어요."}</strong>
      <p>{operator || customerLoginRequired ? "이메일 또는 카카오 고객 계정으로 로그인하면 주문을 계속할 수 있습니다." : "다시 확인하거나 고객 계정으로 재로그인해 주세요. 무료 견적문의도 가능합니다."}</p>
      <div>{!customerLoginRequired && !operator && <button type="button" onClick={onRefresh}>다시 확인</button>}
      <button type="button" onClick={onSignIn}>고객 계정 로그인</button></div>
    </div>
  );

  async function upload() {
    if (busy || !consent) return;
    setBusy(true);
    setError("");
    try {
      await submitCertificate(file.current?.files?.[0]);
      if (file.current) file.current.value = "";
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "제출하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset style={{ margin: "0 0 16px", padding: 16, border: "1px solid var(--border, #ddd)", borderRadius: 8 }}>
      <legend>첫 자재 주문 전에 사업자등록증 제출</legend>
      <p>제목, 사업자등록번호 10자리, 상호, 대표자명, 사업장 소재지가 잘 보이는 파일을 올려 주세요. 확인되면 관리자 승인 없이 바로 주문할 수 있습니다.</p>
      <label>사업자등록증 파일 (PDF·JPG·PNG, 최대 4MB)
        <input ref={file} type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy} style={{ display: "block", margin: "8px 0" }} />
      </label>
      <p>주문 자격 확인에만 사용합니다. 파일과 읽어낸 내용은 확인에만 사용하며 저장하지 않습니다. 계정에는 확인 결과와 시각만 남깁니다. 주민등록번호 등 확인에 필요 없는 정보는 가려 주세요. 미제출 시 견적문의는 가능합니다.</p>
      <label style={{ display: "block", margin: "8px 0" }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={busy} /> 사업자등록증을 자동으로 읽어 확인하는 데 동의합니다.
       <a href="/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a></label>
      <button type="button" onClick={upload} disabled={!consent || busy}>{busy ? "등록증 확인 중…" : "사업자등록증 제출"}</button>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}

