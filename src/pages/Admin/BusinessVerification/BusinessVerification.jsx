import React, { useEffect, useState } from "react";
import MainLayout from "../../../components/layout/MainLayout";
import { supabase } from "../../../lib/supabaseClient";
import { certificateBucket } from "../../../components/checkout/businessVerification";

export default function BusinessVerification() {
  const [rows, setRows] = useState(null);
  const [pendingCleanup, setPendingCleanup] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load() {
    setBusy(true);
    setError("");
    try {
      const { data, error: readError } = await supabase.rpc("dk_business_pending");
      if (readError) throw readError;
      setRows(data || []);
      const { data: cleanup, error: cleanupError } = await supabase.rpc("dk_business_reviewed_files");
      if (cleanupError) throw cleanupError;
      setPendingCleanup((cleanup || []).map((row) => row.object_name));
    } catch {
      setRows(null);
      setError("신청 목록을 확인할 권한이 없거나 잠시 연결이 불안정합니다.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { void load(); }, []);
  async function download(row) {
    setError("");
    setBusy(true);
    try {
      const { data, error: downloadError } = await supabase.storage.from(certificateBucket).download(row.object_name);
      if (downloadError || !data) throw downloadError || new Error("Missing document");
      const suffix = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" }[data.type.split(";")[0]];
      if (!suffix) throw new Error("Invalid document format");
      const objectUrl = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `business-certificate.${suffix}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setError("등록증을 다운로드하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }
  async function review(row, approved) {
    if (!window.confirm(approved ? "이 계정의 사업자등록증을 승인할까요?" : "이 신청을 반려할까요?")) return;
    setError("");
    setBusy(true);
    try {
      const { error: reviewError } = await supabase.rpc("dk_business_review", {
        p_user_id: row.user_id, p_object_name: row.object_name, p_approved: approved,
      });
      if (reviewError) throw reviewError;
      const { error: cleanupError } = await supabase.storage.from(certificateBucket).remove([row.object_name]);
      await load();
      if (cleanupError) setError("심사는 저장됐지만 원본을 삭제하지 못했습니다. 다시 삭제해 주세요.");
    } catch {
      setError("처리하지 못했습니다. 목록을 새로 읽고 다시 시도해 주세요.");
      setBusy(false);
    }
  }
  async function retryCleanup() {
    setBusy(true);
    setError("");
    try {
      const { error: cleanupError } = await supabase.storage.from(certificateBucket).remove(pendingCleanup);
      if (cleanupError) throw cleanupError;
      await load();
    } catch {
      setError("처리된 원본을 삭제하지 못했습니다.");
      setBusy(false);
    }
  }
  return <MainLayout>
    <section style={{ maxWidth: 760, margin: "24px auto", padding: 16 }}>
      <h1>사업자등록증 확인</h1>
      <button type="button" onClick={load} disabled={busy}>목록 새로고침</button>
      {error && <p role="alert">{error}</p>}
      {pendingCleanup.length > 0 && <button type="button" disabled={busy} onClick={retryCleanup}>
        심사 완료 원본 {pendingCleanup.length}건 삭제 재시도
      </button>}
      {rows?.length === 0 && <p>확인할 신청이 없습니다.</p>}
      {rows?.map((row) => <article key={row.user_id} style={{ padding: "12px 0" }}>
        <p><strong>{row.account_email || "회원"}</strong> · {new Date(row.submitted_at).toLocaleString("ko-KR")}</p>
        <button type="button" disabled={busy} onClick={() => download(row)}>등록증 다운로드</button>{" "}
        <button type="button" disabled={busy} onClick={() => review(row, true)}>승인</button>{" "}
        <button type="button" disabled={busy} onClick={() => review(row, false)}>반려</button>
      </article>)}
    </section>
  </MainLayout>;
}
