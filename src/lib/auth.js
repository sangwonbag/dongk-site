import { closeQuoteSession, verifyOperator } from '../services/inquiryQuoteService.js';
import { supabase } from './supabaseClient.js';
import { isExpired, verifiedCustomer } from '../services/recoverySession.js';

const AUTH_KEY = 'dk_auth_user';

export const getCurrentUser = () => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const userStr = localStorage.getItem(AUTH_KEY);
    if (!userStr) return null;
    const saved = JSON.parse(userStr);
    if ((saved?.role === 'admin' || saved?.role === 'staff') && !saved.inquiryOperator) return null;
    return saved;
  } catch (e) {
    console.error('Failed to parse auth data', e);
    return null;
  }
};

// Mask sensitive string for Korean UI display (e.g. psw****, psw****@naver.com)
export const maskString = (str) => {
  if (!str || typeof str !== 'string') return '';
  const trimmed = str.trim();
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    if (local.length <= 2) return `${local.charAt(0)}*@${domain}`;
    if (local.length <= 4) return `${local.slice(0, 2)}**@${domain}`;
    return `${local.slice(0, 3)}${'*'.repeat(Math.max(1, local.length - 3))}@${domain}`;
  }
  if (trimmed.length <= 2) return `${trimmed.charAt(0)}*`;
  if (trimmed.length <= 4) return `${trimmed.slice(0, 2)}${'*'.repeat(trimmed.length - 2)}`;
  if (trimmed.length <= 6) return `${trimmed.slice(0, 3)}***`;
  return `${trimmed.slice(0, 3)}${'*'.repeat(Math.min(4, trimmed.length - 3))}`;
};


async function identity(body) {
  if (!supabase) throw new Error('No auth service');
  const { data, error } = await supabase.functions.invoke('dk-storefront-identity', {body});
  if (error || !data) throw new Error('Account service unavailable');
  return data;
}

export const checkDuplicateUsername = async (username) => {
  const value=String(username || '').trim();
  if (!/^[a-z0-9]{4,40}$/i.test(value)) return {error:'아이디는 영문과 숫자 4~40자로 입력해 주세요.'};
  try {
    const data=await identity({mode:'available',username:value});
    if (data.ok) return {isDuplicate:!data.available};
  } catch { /* No account details in error responses. */ }
  return {error:'아이디 확인이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.'};
};

export const signup = async (input) => {
  const username=String(input.username || '').trim().toLowerCase();
  const email=String(input.email || '').trim().toLowerCase();
  const password=String(input.password || '');
  if (!supabase || !email || !/^[a-z0-9]{4,40}$/.test(username) || password.length < 8 ||
      !input.terms_agreed_at || !input.privacy_agreed_at || !input.age_confirmed_at)
    return {success:false,message:'이메일, 아이디, 비밀번호와 필수 동의를 확인해 주세요.'};
  try {
    const {error}=await supabase.auth.signUp({email,password,options:{
      emailRedirectTo:'https://dkfloor.co.kr/login',
      data:{username,name:input.name.trim(),phone:input.phone.trim(),user_type:'일반',
        dk_signup:true, terms_accepted:true, privacy_accepted:true, age_confirmed:true,
        marketing_agreed:input.marketing_agreed===true,
        address:input.address || null,address_detail:input.address_detail || null}
    }});
    if (!error) return {success:true};
    if (error.code==='weak_password') return {success:false,message:'다른 사이트에서 쓰지 않은 안전한 비밀번호를 입력해 주세요.'};
    if (error.status===429) return {success:false,message:'가입 요청이 많습니다. 잠시 후 다시 시도해 주세요.'};
  } catch { /* Do not log registration inputs. */ }
  return {success:false,message:'회원가입을 완료하지 못했습니다. 이메일과 아이디를 확인하거나 고객센터에 문의해 주세요.'};
};

export const login = async (id, password) => {
  const cleanId = String(id || '').trim().replace(/[\u200B-\u200D\uFEFF]/g, '');
  const cleanPassword = String(password ?? '');

  if (!cleanId || !cleanPassword) {
    return { success: false, statusType: 'validation_error', message: '아이디와 비밀번호를 모두 입력해 주세요.' };
  }

  if (!supabase) {
    return { success: false, isNetworkError: true, statusType: 'network_error', message: '서버와 연결할 수 없습니다. 인터넷 연결을 확인한 후 다시 시도해 주세요.' };
  }

  try {
    const isEmailInput = cleanId.includes('@');
    if (isEmailInput) {
      let operator;
      try {
        operator = await verifyOperator({ email: cleanId, password: cleanPassword });
      } catch (error) {
        if (!['LOGIN_FAILED', 'QUOTE_ADMIN_REQUIRED'].includes(error.message)) {
          await closeQuoteSession().catch(() => {});
          throw error;
        }
      }
      if (operator) {
        const { data } = await operator.auth.getSession();
        const account = data?.session?.user;
        if (!account) throw new Error('Operator session missing');
        const user = {
          id: account.id,
          username: cleanId,
          name: '관리자',
          email: account.email,
          role: 'admin',
          inquiryOperator: true,
          isLoggedIn: true
        };
        localStorage.setItem(AUTH_KEY, JSON.stringify(user));
        return { success: true, user, statusType: 'success' };
      }
    }


    if (!isEmailInput) {
      const account = await identity({
        mode:'login',username:cleanId,
        password:cleanPassword.trim().replace(/[\u200B-\u200D\uFEFF]/g,'')
      });
      if (account.limited) return {success:false,message:'로그인 시도가 많습니다. 5분 후 다시 시도해 주세요.'};
      if (!account.ok || !account.user?.id || account.user.role!=='user') {
        return {success:false,isAuthFailed:true,statusType:'auth_failed',
          message:'아이디와 비밀번호를 확인해 주세요. 새 회원과 관리자는 이메일로 로그인해 주세요.'};
      }
      // This display profile is not a Supabase session. Orders and operator actions
      // continue to require a separate verified session on the server.
      const user={...account.user,role:'user',legacyCustomer:true,isLoggedIn:true};
      localStorage.setItem(AUTH_KEY,JSON.stringify(user));
      return {success:true,user,statusType:'success'};
    }
    // 5초 기준 안전 타임아웃 래퍼 (타임아웃 발생 시 throw하지 않고 에러 객체 반환)
    const withQueryTimeout = async (p, ms = 5000) => {
      let timer;
      try {
        const timeoutPromise = new Promise((resolve) => {
          timer = setTimeout(() => {
            resolve({
              data: null,
              error: {
                isTimeout: true,
                message: '인증 서버 응답 시간이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.'
              }
            });
          }, ms);
        });
        return await Promise.race([p, timeoutPromise]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    if (isEmailInput) {
      try {
        const { data: authData, error: authErr } = await withQueryTimeout(
          supabase.auth.signInWithPassword({
            email: cleanId,
            password: cleanPassword
          }),
          8000
        );

        if (!authErr && authData?.user) {
          const sUser = authData.user;
          const { data: foundProf } = await supabase
            .from('profiles')
            .select('id, username, name, phone, company_name, user_type, role')
            .eq('id', sUser.id)
            .limit(1)
            .maybeSingle();

          const user = {
            id: sUser.id,
            username: foundProf?.username || cleanId,
            name: foundProf?.name || sUser.user_metadata?.name || '회원',
            phone: foundProf?.phone || sUser.user_metadata?.phone || '',
            company_name: foundProf?.company_name || null,
            user_type: foundProf?.user_type || '일반',
            role: 'user',
            email: sUser.email || cleanId,
            isLoggedIn: true
          };

          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(AUTH_KEY, JSON.stringify(user));
          }
          return { success: true, user, statusType: 'success' };
        }
      } catch (authEx) {
        if (authEx.isTimeout) {
          return { 
            success: false, 
            isTimeout: true, 
            statusType: 'timeout', 
            message: '인증 응답 시간이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.' 
          };
        }
      }
    }

    // 일치하는 계정 없음
    return { 
      success: false, 
      isAuthFailed: true, 
      statusType: 'auth_failed', 
      message: '아이디 또는 비밀번호가 올바르지 않습니다.' 
    };

  } catch (err) {
    
    if (err.isTimeout) {
      return { 
        success: false, 
        isTimeout: true, 
        statusType: 'timeout', 
        message: '인증 서버 응답 시간이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.' 
      };
    }
    // 네트워크 오류 판별
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { 
        success: false, 
        isNetworkError: true, 
        statusType: 'network_error', 
        message: '서버와 연결할 수 없습니다. 인터넷 연결을 확인한 후 다시 시도해 주세요.' 
      };
    }
    return { 
      success: false, 
      isNetworkError: true, 
      statusType: 'network_error', 
      message: '서버와 연결할 수 없습니다. 인터넷 연결을 확인한 후 다시 시도해 주세요.' 
    };
  }
};


export const findUsernameByEmail = async () => ({
  success:false,message:'아이디를 잊으셨다면 고객센터로 문의해 주세요.'
});
let resetPwdAttempts = 0;
let lastResetPwdReset = Date.now();
/**
 * Request password reset email via Supabase Auth.
 */
export const requestPasswordReset = async (email) => {
  if (!supabase) return { success: false, message: '서버 연결에 실패했습니다.' };

  const cleanEmail = String(email || '').trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!cleanEmail || !emailRegex.test(cleanEmail)) {
    return { success: false, message: '올바른 이메일 주소 형식을 입력해주세요.' };
  }

  const now = Date.now();
  if (now - lastResetPwdReset > 5 * 60 * 1000) {
    resetPwdAttempts = 0;
    lastResetPwdReset = now;
  }
  resetPwdAttempts++;
  if (resetPwdAttempts > 5) {
    return { success: false, message: '요청 횟수를 초과했습니다. 잠시 후(약 5분 후) 다시 시도해 주세요.' };
  }


  try {
    const isLocalhost = typeof window !== 'undefined' && 
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const redirectTo = isLocalhost 
      ? `${window.location.origin}/reset-password` 
      : 'https://dkfloor.co.kr/reset-password';

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo
    });

    if (error) {
      console.warn('resetPasswordForEmail error:', error);
      if (error.status === 429 || error.code === 'over_email_send_rate_limit' || error.message?.includes('rate limit')) {
        return {
          success: false,
          message: '이메일 발송 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.'
        };
      }
      return { success: false, message: error.message || '비밀번호 재설정 이메일 발송에 실패했습니다.' };
    }

    return {
      success: true,
      message: '가입하신 이메일로 비밀번호 재설정 안내를 요청했습니다. 메일함을 확인해 주세요.'
    };

  } catch (err) {
    console.error('requestPasswordReset exception:', err);
    return { success: false, message: `비밀번호 재설정 요청 중 오류가 발생했습니다. (${err.message || err.toString()})` };
  }
};

// Never fall back to an unrelated storefront session, even after an expired redirect.
export const updatePasswordWithSession = async (newPassword, recovery) => {
  const invalid = { success: false, expired: true, message: '인증이 만료되었습니다. 링크를 다시 요청해 주세요.' };
  if (isExpired(recovery)) return invalid;
  const cleanPassword = String(newPassword || '');
  if (cleanPassword.length < 8) {
    return { success: false, message: '비밀번호는 최소 8자 이상이어야 합니다.' };
  }

  const { client, id } = recovery;
  try {
    await verifiedCustomer(client, id);
    if (isExpired(recovery)) return invalid;
    const { data, error } = await client.auth.updateUser({ password: cleanPassword });
    if (error) {
      if (error.code === 'weak_password' || error.code === 'same_password') {
        return { success: false, message: '이전과 다른 비밀번호를 영문, 숫자, 특수문자를 조합해 입력해 주세요.' };
      }
      return invalid;
    }
    if (data?.user?.id !== id) return invalid;
  } catch {
    return invalid;
  }
  return { success:true };
};
export const logout = () => {
  if (typeof window !== 'undefined') closeQuoteSession().catch(() => {});
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(AUTH_KEY);
  }
};

export const isAdmin = () => {
  const user = getCurrentUser();
  return user && user.isLoggedIn && user.inquiryOperator === true && user.role === 'admin';
};
