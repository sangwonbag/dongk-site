/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { hasOperatorSession, quoteError, verifyOperator } from '../services/inquiryQuoteService';

const InquiryAccess = createContext({ client: null, checking: false });
export const useInquiryAccess = () => useContext(InquiryAccess);

export function InquiryAccessProvider({ children, operatorId }) {
  const [client, setClient] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(operatorId && hasOperatorSession()));
  const [error, setError] = useState('');
  const generation = useRef(0);

  const invalidate = useCallback(() => { generation.current++; }, []);
  const lock = useCallback(() => {
    invalidate();
    setClient(null);
    setChecking(false);
    setError('');
  }, [invalidate]);

  const verify = useCallback(async () => {
    const current = ++generation.current;
    if (!operatorId) return;
    try {
      const verified = await verifyOperator(undefined, operatorId);
      if (current !== generation.current) return;
      setClient(verified);
      setError('');
    } catch (err) {
      if (current !== generation.current) return;
      setClient(null);
      setError(quoteError(err));
    } finally {
      if (current === generation.current) setChecking(false);
    }
  }, [operatorId]);

  useEffect(() => {
    let active = true;
    // Defer the restore until the mounted instance is known (React StrictMode).
    queueMicrotask(() => { if (active) verify(); });
    const onStorage = event => {
      if (event.key === 'dk_auth_user') lock();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      invalidate();
      window.removeEventListener('storage', onStorage);
    };
  }, [verify, lock, invalidate]);

  useEffect(() => {
    if (!client) return;
    const recheck = () => { if (!document.hidden) verify(); };
    const subscription = client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || session?.user.id !== operatorId) lock();
    }).data.subscription;
    const timer = window.setInterval(recheck, 60000);
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('pageshow', recheck);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('pageshow', recheck);
      subscription.unsubscribe();
    };
  }, [client, verify, lock, operatorId]);

  return <InquiryAccess.Provider value={{ client, checking, error, verify }}>
    {children}
  </InquiryAccess.Provider>;
}
