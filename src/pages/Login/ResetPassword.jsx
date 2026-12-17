import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { takeCustomerLink } from "../../lib/operatorRecoveryLink.js";
import { openCustomerRecovery, releaseTemporary } from "../../services/recoverySession.js";
import { updatePasswordWithSession } from "../../lib/auth";
import { Eye, EyeOff, CheckCircle, AlertCircle, ArrowLeft } from "lucide-react";
import SEO from "../../components/seo/SEO";
import "./ResetPassword.css";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSessionReady, setIsSessionReady] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);

  const recovery = useRef(null);
  const submitting = useRef(false);
  const [email, setEmail] = useState("");
  const [ambiguous, setAmbiguous] = useState(false);
  const [syncWarning, setSyncWarning] = useState(false);

  useEffect(() => {
    let active = true;
    // StrictMode runs setup twice. Only the mounted effect consumes the link.
    queueMicrotask(async () => {
      if (!active) return;
      const link = takeCustomerLink();
      try {
        if (link?.ambiguous) { setAmbiguous(true); return; }
        const verified = await openCustomerRecovery(link);
        if (!active) { await releaseTemporary(verified.client); return; }
        recovery.current = verified;
        setEmail(verified.email);
        setIsSessionReady(true);
      } catch {
        if (active) setIsSessionReady(false);
      } finally {
        if (active) setIsChecking(false);
      }
    });
    return () => {
      active = false;
      releaseTemporary(recovery.current?.client);
      recovery.current = null;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting.current || !recovery.current) return;
    setErrorMsg("");

    const cleanPass = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (!cleanPass) {
      setErrorMsg("새 비밀번호를 입력해주세요.");
      return;
    }

    if (cleanPass.length < 6) {
      setErrorMsg("비밀번호는 최소 6자 이상이어야 합니다.");
      return;
    }

    if (cleanPass !== cleanConfirm) {
      setErrorMsg("비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    const session = recovery.current;
    try {
      const res = await updatePasswordWithSession(cleanPass, session);
      if (session !== recovery.current) return;
      if (res.success || res.expired) {
        recovery.current = null;
        releaseTemporary(session.client);
        setNewPassword("");
        setConfirmPassword("");
        setEmail("");
        setIsSessionReady(false);
        setSyncWarning(Boolean(res.syncWarning));
        setIsSuccess(res.success);
      } else {
        setErrorMsg(res.message || "비밀번호 변경에 실패했습니다.");
      }
    } catch {
      setErrorMsg("비밀번호 변경 중 오류가 발생했습니다.");
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <SEO title="비밀번호 재설정 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/reset-password" />
      <div className="reset-pwd-container">
        <div className="reset-pwd-box">
          {isSuccess ? (
            <div className="reset-pwd-success-card">
              <div className="success-icon-wrap">
                <CheckCircle size={48} color="#10b981" />
              </div>
              <h2 className="success-title">비밀번호가 변경되었습니다</h2>
              <p className="success-desc">
                {syncWarning
                  ? "계정 비밀번호는 변경됐지만 회원 정보와 동기화되지 않았습니다. 고객센터에 문의해 주세요."
                  : "새 비밀번호로 다시 로그인해 주세요."}
              </p>
              <button
                type="button"
                className="btn-primary-reset"
                onClick={() => navigate("/login")}
              >
                로그인 화면으로 이동
              </button>
            </div>
          ) : isChecking ? (
            <div className="reset-pwd-checking">
              <div className="pwd-spinner" />
              <p>인증 상태를 확인하고 있습니다...</p>
            </div>
          ) : !isSessionReady ? (
            <div className="reset-pwd-invalid-card">
              <div className="invalid-icon-wrap">
                <AlertCircle size={44} color="#ef4444" />
              </div>
              <h2 className="invalid-title">{ambiguous ? "링크의 연결 경로를 확인할 수 없습니다" : "만료되거나 유효하지 않은 링크입니다"}</h2>
              <p className="invalid-desc">
                {ambiguous
                  ? "고객은 로그인 화면에서 비밀번호 찾기를, 관리자는 통합관리에서 비밀번호 재설정을 다시 요청해 주세요."
                  : "로그인 화면에서 비밀번호 찾기를 다시 요청해 주세요."}
              </p>
              <button
                type="button"
                className="btn-primary-reset"
                onClick={() => navigate("/login")}
              >
                로그인 화면으로 돌아가기
              </button>
              {ambiguous && <p><a href="/operator/password">관리자 재설정 메일 다시 요청하기</a></p>}
            </div>
          ) : (
            <div className="reset-pwd-form-wrap">
              <div className="reset-pwd-header">
                <button 
                  type="button" 
                  className="btn-back-link" 
                  onClick={() => navigate("/login")}
                  aria-label="로그인으로 돌아가기"
                >
                  <ArrowLeft size={18} />
                  <span>로그인으로 돌아가기</span>
                </button>
                <h1 className="reset-pwd-title">새 비밀번호 설정</h1>
                <p className="reset-pwd-subtitle">
                  {email} 계정의 새로운 비밀번호를 설정해 주세요.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="reset-pwd-form">
                <div className="form-group-pwd">
                  <label htmlFor="newPassword">새 비밀번호</label>
                  <div className="pwd-input-wrapper">
                    <input
                      id="newPassword"
                      type={showNewPassword ? "text" : "password"}
                      placeholder="6자 이상 입력"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="pwd-input"
                      autoComplete="new-password"
                      disabled={isSubmitting}
                      required
                    />
                    <button
                      type="button"
                      className="pwd-eye-btn"
                      onClick={() => setShowNewPassword(prev => !prev)}
                      aria-label={showNewPassword ? "비밀번호 숨기기" : "비밀번호 표시"}
                    >
                      {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="form-group-pwd">
                  <label htmlFor="confirmPassword">새 비밀번호 확인</label>
                  <div className="pwd-input-wrapper">
                    <input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="비밀번호를 한 번 더 입력하세요"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="pwd-input"
                      autoComplete="new-password"
                      disabled={isSubmitting}
                      required
                    />
                    <button
                      type="button"
                      className="pwd-eye-btn"
                      onClick={() => setShowConfirmPassword(prev => !prev)}
                      aria-label={showConfirmPassword ? "비밀번호 숨기기" : "비밀번호 표시"}
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="pwd-error-banner" role="alert">
                    <AlertCircle size={16} />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn-primary-reset"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "비밀번호 변경 중..." : "비밀번호 변경 완료"}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}

