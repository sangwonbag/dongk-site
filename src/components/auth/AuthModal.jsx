import React, { useState, useRef, useEffect } from "react";
import { X, Eye, EyeOff, Mail, ArrowLeft, CheckCircle } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabaseClient";
import { requestPasswordReset } from "../../lib/auth";
import { useLocation, useNavigate } from "react-router-dom";
import { getSafeRedirectUrl } from "../../utils/urlUtils";
import "./AuthModal.css";

export default function AuthModal({ isOpen, onClose, onSuccess }) {
  const { login: authLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("login"); // "login" | "find-id" | "find-password"

  // 로그인 상태
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginButtonStatus, setLoginButtonStatus] = useState("idle"); // "idle" | "submitting" | "auth_failed" | "network_error" | "timeout"
  const isSubmittingRef = useRef(false);

  // 비밀번호 찾기 상태
  const [resetEmail, setResetEmail] = useState("");
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetResult, setResetResult] = useState(null);

  const [loading, setLoading] = useState(false);

    // Keyboard accessibility: Escape key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const openSignup = () => {
    const requested = new URLSearchParams(location.search).get("redirect");
    const here = /^\/(?:signup|reset-password|account\/update-password|operator\/password)(?:\/|$)/i.test(location.pathname)
      ? "" : location.pathname + location.search;
    const redirect = getSafeRedirectUrl(requested ?? here, "");
    onClose();
    navigate(redirect ? `/signup?redirect=${encodeURIComponent(redirect)}` : "/signup");
  };

  const handleKakaoLogin = async () => {
    try {
      if (!supabase) throw new Error("Supabase 클라이언트가 초기화되지 않았습니다.");
      setLoginError("");
      const isLocalhost = typeof window !== "undefined" && 
        (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
      const baseRedirectUrl = isLocalhost 
        ? `${window.location.origin}/login-callback` 
        : "https://dkfloor.co.kr/login-callback";
      
      const currentPath = window.location.pathname + window.location.search;
      await supabase.auth.signInWithOAuth({
        provider: "kakao",
        options: {
          redirectTo: `${baseRedirectUrl}?redirect=${encodeURIComponent(currentPath)}`,
          scopes: "profile_nickname profile_image"
        }
      });
    } catch (err) {
      console.error("Kakao login error:", err);
      setLoginError(`카카오 로그인 연결 중 오류가 발생했습니다. (${err.message || err.toString()})`);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (loading || isSubmittingRef.current) return;

    setLoginError("");

    const submittedId = (loginId || e.currentTarget?.elements?.loginId?.value || "").trim();
    const submittedPw = (loginPw || e.currentTarget?.elements?.loginPw?.value || "");

    if (!submittedId || !submittedPw) {
      setLoginError("아이디 또는 이메일과 비밀번호를 입력해 주세요.");
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    setLoginButtonStatus("submitting");

    try {
      const res = await authLogin(submittedId, submittedPw);
      if (res.success && res.user) {
        if (onSuccess) onSuccess(res.user);
        onClose();
        if (res.user.role === 'admin' || res.user.role === 'staff') {
          if (typeof window !== 'undefined' && (window.location.pathname === '/' || window.location.pathname === '/login')) {
            window.location.href = '/admin';
          }
        }
      } else {
        setLoginError(res.message || "아이디 또는 비밀번호가 올바르지 않습니다.");
        if (res.statusType === "network_error") {
          setLoginButtonStatus("network_error");
        } else if (res.statusType === "timeout") {
          setLoginButtonStatus("timeout");
        } else {
          setLoginButtonStatus("auth_failed");
        }
        // 비밀번호 초기화 및 아이디 유지
        setLoginPw("");
      }
    } catch (err) {
      console.error(err);
      setLoginError("서버와 연결할 수 없습니다. 인터넷 연결을 확인한 후 다시 시도해 주세요.");
      setLoginButtonStatus("network_error");
      setLoginPw("");
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    const email = resetEmail.trim();
    if (!email) {
      setResetResult({ success: false, message: "이메일 주소를 입력해 주세요." });
      return;
    }

    setIsSendingReset(true);
    setResetResult(null);

    try {
      const res = await requestPasswordReset(email);
      setResetResult(res);
    } catch (err) {
      console.error(err);
      setResetResult({ success: false, message: "비밀번호 재설정 요청 중 오류가 발생했습니다." });
    } finally {
      setIsSendingReset(false);
    }
  };

  const getLoginButtonText = () => {
    switch (loginButtonStatus) {
      case "submitting":
        return "로그인 중...";
      case "auth_failed":
        return "아이디 또는 비밀번호 오류";
      case "network_error":
        return "연결 오류 및 다시 시도";
      case "timeout":
        return "응답 지연 안내 및 다시 시도";
      default:
        return "로그인";
    }
  };

  return (
    <div className="auth-modal-overlay" onClick={onClose}>
      <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="auth-modal-header">
          <h2>동경바닥재</h2>
          <button className="auth-modal-close" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </div>

        {activeTab === "login" && (
          <div className="auth-modal-tabs">
            <button
              className={`auth-tab-btn ${activeTab === "login" ? "active" : ""}`}
              onClick={() => {
                setActiveTab("login");
                setLoginError("");
              }}
            >
              로그인
            </button>
            <button type="button" className="auth-tab-btn" onClick={openSignup}>
              회원가입
            </button>
          </div>
        )}

        <div className="auth-modal-body">
          {activeTab === "login" && (
            <form onSubmit={handleLoginSubmit} className="auth-form">
              <p style={{ fontSize: "14px", lineHeight: 1.55 }}>기존 회원은 아이디와 비밀번호로, 새 회원은 이메일과 비밀번호로 로그인해 주세요.<br />관리자는 인증된 관리자 이메일을 사용해 주세요.</p>
              {/* 1. 아이디 입력 */}
              <div className="auth-form-group">
                <label htmlFor="loginId">아이디 또는 이메일</label>
                <input
                  id="loginId"
                  name="loginId"
                  type="text"
                  placeholder="아이디 또는 이메일을 입력하세요"
                  value={loginId}
                  onChange={(e) => {
                    setLoginId(e.target.value);
                    if (loginButtonStatus !== "idle") setLoginButtonStatus("idle");
                    if (loginError) setLoginError("");
                  }}
                  disabled={loading}
                  autoComplete="username"
                />
              </div>

              {/* 2. 비밀번호 입력 & 보기/숨기기 */}
              <div className="auth-form-group">
                <label>비밀번호</label>
                <div className="auth-password-wrapper">
                  <input
                    id="loginPw"
                    name="loginPw"
                    type={showPassword ? "text" : "password"}
                    placeholder="비밀번호를 입력하세요"
                    value={loginPw}
                    onChange={(e) => {
                      setLoginPw(e.target.value);
                      if (loginButtonStatus !== "idle") setLoginButtonStatus("idle");
                      if (loginError) setLoginError("");
                    }}
                    disabled={loading}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {loginError && <div className="auth-error-msg">{loginError}</div>}

              {/* 3. 일반 로그인 버튼 */}
              <button 
                type="submit" 
                className={`btn-auth-submit ${loginButtonStatus !== 'idle' ? loginButtonStatus : ''}`} 
                disabled={loading}
              >
                {getLoginButtonText()}
              </button>

              {/* 4. 아이디 찾기 | 비밀번호 찾기 */}
              <div className="auth-recovery-links">
                <button
                  type="button"
                  className="auth-recovery-link-btn"
                  onClick={() => {
                    setActiveTab("find-id");
                  }}
                >
                  아이디 찾기
                </button>
                <span className="auth-recovery-divider">|</span>
                <button
                  type="button"
                  className="auth-recovery-link-btn"
                  onClick={() => {
                    setActiveTab("find-password");
                    setResetResult(null);
                    setResetEmail("");
                  }}
                >
                  비밀번호 찾기
                </button>
              </div>

              {/* 5. 구분선 '또는' */}
              <div className="auth-divider">
                <span>또는</span>
              </div>

              {/* 6. 노란색 카카오 로그인 버튼 (카카오로 시작하기) */}
              <button
                type="button"
                className="btn-kakao-auth"
                onClick={handleKakaoLogin}
                disabled={loading}
              >
                <svg className="kakao-icon" viewBox="0 0 24 24" width="18" height="18" style={{ marginRight: '8px' }}>
                  <path fill="currentColor" d="M12 3c-4.97 0-9 3.185-9 7.115 0 2.558 1.707 4.8 4.27 6.054-.189.656-.68 2.361-.778 2.756-.122.499.182.493.385.357.16-.107 2.508-1.56 3.53-2.254.512.071 1.04.11 1.58.11 4.97 0 9-3.186 9-7.115C21 6.185 16.97 3 12 3z"/>
                </svg>
                카카오로 시작하기
              </button>
            </form>
          )}

          {/* 아이디 찾기 서브뷰 */}
          {activeTab === "find-id" && (
            <div className="auth-subview">
              <button
                type="button"
                className="auth-btn-back"
                onClick={() => {
                  setActiveTab("login");
                }}
              >
                <ArrowLeft size={16} />
                <span>로그인으로 돌아가기</span>
              </button>
              <h3 className="auth-subview-title">아이디 찾기</h3>
              <p className="auth-subview-desc">기존 아이디 회원은 가입 아이디로, 새 회원은 이메일로 로그인해 주세요. 아이디를 잊으셨다면 고객센터로 문의해 주세요.</p>
            </div>
          )}

          {/* 비밀번호 찾기 서브뷰 */}
          {activeTab === "find-password" && (
            <div className="auth-subview">
              <button
                type="button"
                className="auth-btn-back"
                onClick={() => {
                  setActiveTab("login");
                  setResetResult(null);
                }}
              >
                <ArrowLeft size={16} />
                <span>로그인으로 돌아가기</span>
              </button>
              <h3 className="auth-subview-title">비밀번호 찾기</h3>
              <p className="auth-subview-desc">
                가입 시 등록하신 이메일 주소를 입력하시면<br />
                비밀번호 재설정 링크를 보내드립니다.
              </p>

              {!resetResult?.success ? (
                <form onSubmit={handleResetPasswordSubmit} className="auth-form">
                  <div className="auth-form-group">
                    <label>등록된 이메일</label>
                    <div className="auth-input-with-icon">
                      <Mail size={16} className="auth-field-icon" />
                      <input
                        type="email"
                        placeholder="example@email.com"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        disabled={isSendingReset}
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  {resetResult && !resetResult.success && (
                    <div className="auth-error-msg" role="alert">
                      {resetResult.message}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="btn-auth-submit"
                    disabled={isSendingReset}
                  >
                    {isSendingReset ? "발송 중..." : "비밀번호 재설정 링크 발송"}
                  </button>
                </form>
              ) : (
                <div className="auth-result-box">
                  <div className="auth-result-icon">
                    <CheckCircle size={36} color="#10b981" />
                  </div>
                  <h4 className="auth-result-title">재설정 링크 발송 완료</h4>
                  <p className="auth-result-desc">
                    {resetResult.message}
                  </p>
                  <button
                    type="button"
                    className="btn-auth-submit"
                    onClick={() => {
                      setActiveTab("login");
                      setResetResult(null);
                    }}
                  >
                    로그인 화면으로
                  </button>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
