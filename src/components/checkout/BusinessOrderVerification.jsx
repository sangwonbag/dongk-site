import React, { useRef, useState } from "react";
import { mayOrder, submitCertificate } from "./businessVerification";

export default function BusinessOrderVerification({ userId, gate, onRefresh, loading, failed }) {
  const file = useRef(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!userId || gate?.mode === "disabled") return null;
  const reviewerLink = gate?.mayReview ? <p><a href="/admin/business-verification">사업자등록증 확인 관리</a></p> : null;
  if (loading) return <p role="status">사업자등록증 제출 상태 확인 중…</p>;
  if (failed || !gate) return <div role="alert">제출 상태를 조회하지 못했습니다. <button type="button" onClick={onRefresh}>다시 확인</button></div>;
  if (mayOrder(gate)) return <><p role="status">사업자등록증 {gate.status === "approved" ? "확인" : "제출"} 완료</p>{reviewerLink}</>;
  if (gate.status === "submitted") return <p role="status">사업자등록증을 확인 중입니다. 확인이 끝나면 주문할 수 있습니다. <button type="button" onClick={onRefresh}>상태 확인</button></p>;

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
      {reviewerLink}
      {gate.status === "rejected" && <p role="alert">등록증을 확인하지 못했습니다. 읽을 수 있는 파일을 다시 제출해 주세요.</p>}
      <p>전 브랜드 자재 주문에 한 번만 필요합니다. 상품 조회와 견적문의는 제출 없이 이용할 수 있습니다.</p>
      <label>사업자등록증 파일 (PDF·JPG·PNG, 최대 5MB)
        <input ref={file} type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy} style={{ display: "block", margin: "8px 0" }} />
      </label>
      <p>사업자 확인에만 사용합니다. 확인에 불필요한 개인정보가 보인다면 가린 뒤 제출해 주세요.</p>
      <label style={{ display: "block", margin: "8px 0" }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={busy} /> 사업자 확인을 위한 등록증 제출에 동의합니다.
      </label>
      <button type="button" onClick={upload} disabled={!consent || busy}>{busy ? "제출 중…" : "사업자등록증 제출"}</button>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
