import React, { useEffect, useEffectEvent, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../contexts/AuthContext';
import { useInquiryAccess } from '../../contexts/InquiryAccessContext';
import { Bell, BellOff, X, ExternalLink } from 'lucide-react';
import './AdminOrderNotifier.css';

const LOCAL_STORAGE_KEY = 'dongk_notified_ids';
const MUTE_STORAGE_KEY = 'dongk_notifier_muted';

// Audio chime using Web Audio API
const playChime = () => {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const playNote = (freq, startTime, duration) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      
      gain.gain.setValueAtTime(0.08, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    };
    
    playNote(659.25, audioCtx.currentTime, 0.4);
    playNote(880.00, audioCtx.currentTime + 0.12, 0.5);
  } catch (e) {
    console.warn('[Notifier] Audio context playback blocked or unsupported:', e);
  }
};

// Mask phone number for privacy
const maskPhone = (phone) => {
  if (!phone) return '';
  const cleaned = phone.replace(/[^0-9]/g, '');
  if (cleaned.length === 11) {
    return `${cleaned.substring(0, 3)}-****-${cleaned.substring(7)}`;
  }
  if (cleaned.length === 10) {
    return `${cleaned.substring(0, 3)}-***-${cleaned.substring(6)}`;
  }
  return phone;
};

export default function AdminOrderNotifier() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { client, checking } = useInquiryAccess();
  const inquiryClient = checking ? null : client;
  
  const [toasts, setToasts] = useState([]);
  const [isMuted, setIsMuted] = useState(() => {
    try {
      const saved = localStorage.getItem(MUTE_STORAGE_KEY);
      return saved ? JSON.parse(saved) : true; // Default to muted
    } catch {
      return true;
    }
  });

  const [unread, setUnread] = useState(null);
  const unreadInquiriesCount = inquiryClient && unread?.owner === inquiryClient ? unread.count : 0;

  const isAdminPage = location.pathname.startsWith('/admin') || location.pathname.startsWith('/admin-orders');
  const isUserAdmin = user && user.isLoggedIn && user.role === 'admin';

  const getNotifiedIds = () => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  };

  const addNotifiedId = (id) => {
    try {
      const ids = getNotifiedIds();
      if (!ids.includes(id)) {
        const updated = [id, ...ids].slice(0, 100);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const triggerNotification = useEffectEvent((item, type) => {
    if (type === 'inquiry' && !inquiryClient) return;
    const ids = getNotifiedIds();
    if (ids.includes(item.id)) return; // prevent duplicate

    addNotifiedId(item.id);

    // Chime
    if (!isMuted) {
      playChime();
    }

    // Map item properties to uniform toast layout
    const isOrder = type === 'order';
    
    let title = '';
    let link = '';
    let number = '';
    let amount = 0;
    
    if (isOrder) {
      title = '새 주문이 접수되었습니다';
      link = `/admin-orders?highlight=${item.id}`;
      number = item.order_no;
      amount = item.total_amount;
    } else {
      window.dispatchEvent(new Event('dk-inquiry-arrived'));
      title = /견적/.test(item.inquiry_type || '') ? '새 견적신청이 접수되었습니다' : '새 상담문의가 접수되었습니다';
      link = `/admin/inquiries?id=${encodeURIComponent(item.id)}`;
      number = String(item.id).slice(0, 8).toUpperCase();
    }

    const toastItem = {
      id: item.id,
      owner: isOrder ? null : inquiryClient,
      type,
      title,
      number,
      customer: item.customer_name || item.name || '비회원',
      phone: maskPhone(item.phone),
      amount,
      time: item.created_at,
      link
    };

    setToasts(prev => {
      const list = [toastItem, ...prev];
      return list.slice(0, 3);
    });

    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== item.id));
    }, 9000);
  });

  useEffect(() => {
    if (!isUserAdmin || !isAdminPage || !supabase) return;

    // Order alerts keep using the storefront's existing order session.
    const controller = new AbortController();
    const { signal } = controller;
    const orderChannel = supabase
      .channel('admin-realtime-orders')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, payload => {
        if (!signal.aborted) triggerNotification(payload.new, 'order');
      })
      .subscribe();

    const poll = setInterval(async () => {
      try {
        const { data, error } = await supabase.from('orders')
          .select('id, created_at, order_no, total_amount, customer_name, phone')
          .order('created_at', { ascending: false }).limit(1).abortSignal(signal);
        const item = data?.[0];
        if (!signal.aborted && !error && item && Date.now() - Date.parse(item.created_at) < 600000) {
          triggerNotification(item, 'order');
        }
      } catch {
        if (!signal.aborted) console.warn('[Notifier] Failed to refresh order alerts');
      }
    }, 20000);

    return () => {
      controller.abort();
      clearInterval(poll);
      supabase.removeChannel(orderChannel);
    };
  }, [isUserAdmin, isAdminPage]);

  useEffect(() => {
    if (!isUserAdmin || !isAdminPage || !inquiryClient) return;

    const controller = new AbortController();
    const { signal } = controller;
    let revision = 0;
    async function refreshUnread() {
      if (signal.aborted) return;
      const current = ++revision;
      try {
        // Null and false both mean unread, matching the inquiry inbox.
        const { count, error } = await inquiryClient.from('inquiries')
          .select('id', { count: 'exact', head: true })
          .not('is_read', 'is', true).abortSignal(signal);
        if (signal.aborted || current !== revision) return;
        setUnread(error ? null : { owner: inquiryClient, count: count ?? 0 });
      } catch {
        if (!signal.aborted && current === revision) setUnread(null);
      }
    }

    refreshUnread();
    window.addEventListener('dk-inquiries-updated', refreshUnread);
    const channel = inquiryClient.channel('admin-realtime-inquiries')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inquiries' }, payload => {
        if (signal.aborted) return;
        refreshUnread();
        if (payload.eventType === 'INSERT') triggerNotification(payload.new, 'inquiry');
      })
      .subscribe();

    const poll = setInterval(async () => {
      if (signal.aborted) return;
      refreshUnread();
      try {
        const { data, error } = await inquiryClient.from('inquiries')
          .select('id, created_at, customer_name, name, phone, inquiry_type, is_read')
          .not('is_read', 'is', true)
          .order('created_at', { ascending: false }).limit(1).abortSignal(signal);
        const item = data?.[0];
        if (!signal.aborted && !error && item && Date.now() - Date.parse(item.created_at) < 600000) {
          triggerNotification(item, 'inquiry');
        }
      } catch {
        if (!signal.aborted) console.warn('[Notifier] Failed to refresh inquiry alerts');
      }
    }, 20000);

    return () => {
      controller.abort();
      window.removeEventListener('dk-inquiries-updated', refreshUnread);
      clearInterval(poll);
      inquiryClient.removeChannel(channel);
      setUnread(null);
      setToasts(prev => prev.filter(t => t.type !== 'inquiry'));
    };
  }, [isUserAdmin, isAdminPage, inquiryClient]);

  const toggleMute = () => {
    const newVal = !isMuted;
    setIsMuted(newVal);
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, JSON.stringify(newVal));
    } catch (e) {
      console.error(e);
    }
  };

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const handleAction = (link) => {
    navigate(link);
  };

  if (!isUserAdmin || !isAdminPage) return null;

  return (
    <div className="admin-notifier-fixed-box">
      {/* Sound Controller & Unread Count Badge */}
      <div className="notifier-sound-toggle-card">
        {unreadInquiriesCount > 0 && (
          <div 
            className="unread-inquiries-badge-indicator" 
            onClick={() => navigate('/admin/inquiries?unread=1')}
            title="읽지 않은 견적문의 확인하기"
          >
            읽지 않은 문의 <strong>{unreadInquiriesCount}</strong>건
          </div>
        )}
        <label className="toggle-label" title={isMuted ? "알림음 켜기" : "알림음 끄기"}>
          <input
            type="checkbox"
            checked={!isMuted}
            onChange={toggleMute}
            className="toggle-checkbox"
          />
          <div className="toggle-sound-icon-box">
            {isMuted ? <BellOff size={13} className="text-gray" /> : <Bell size={13} className="text-indigo" />}
          </div>
          <span>{isMuted ? '무음' : '알림음'}</span>
        </label>
      </div>

      {/* Toasts Stack */}
      <div className="notifier-toast-stack">
        {toasts.filter(t => t.type === 'order' || (inquiryClient && t.owner === inquiryClient)).map(toast => (
          <div key={toast.id} className={`toast-alert-card ${toast.type}`}>
            <div className="toast-top-row">
              <span className={`toast-type-badge ${toast.type}`}>
                {toast.type === 'order' ? '주문' : '문의'}
              </span>
              <button className="btn-close-toast" onClick={() => removeToast(toast.id)}>
                <X size={14} />
              </button>
            </div>
            
            <h4 className="toast-title">{toast.title}</h4>
            
            <div className="toast-meta-grid">
              <div className="meta-item">
                <span className="lbl">접수정보</span>
                <span className="val font-mono">{toast.number}</span>
              </div>
              <div className="meta-item">
                <span className="lbl">고객 정보</span>
                <span className="val">{toast.customer} ({toast.phone})</span>
              </div>
              {toast.type !== 'inquiry' && (
                <div className="meta-item">
                  <span className="lbl">결제금액</span>
                  <span className="val price">{(toast.amount || 0).toLocaleString()}원</span>
                </div>
              )}
            </div>

            <button 
              className="btn-toast-action"
              onClick={() => {
                handleAction(toast.link);
                removeToast(toast.id);
              }}
            >
              확인하기 <ExternalLink size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
