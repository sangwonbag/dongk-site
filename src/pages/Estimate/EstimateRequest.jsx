import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import MainLayout from '../../components/layout/MainLayout';
import { OFFICE_PHONE, OFFICE_ADDRESS, NAVER_MAP_URL } from '../../constants/contact';
import { useEstimateCart } from '../../contexts/EstimateCartContext';
import { useAuth } from '../../contexts/AuthContext';
import { 
  Trash2, 
  Plus, 
  Minus, 
  CheckCircle, 
  Phone, 
  MapPin, 
  FileText, 
  X, 
  Truck,
  Layers,
  User
} from 'lucide-react';
import MaterialSearchModal from './MaterialSearchModal';
import { createEstimateInquiry } from '../../services/estimateInquiryService';
import { sendOrderNotification } from '../../services/notificationService';
import { loadDaumPostcode } from '../../utils/loadDaumPostcode';
import { getComputedBrand, formatProductTitle, getProductUnit } from '../../utils/brandUtils';
import { getMaterialImagePath } from '../../utils/materialImageResolver';
import { getProductImageCandidates } from '../../utils/productImageResolver';
import SEO from '../../components/seo/SEO';
import { HIDE_SUB_MATERIALS, ACCESSORIES_ENABLED } from '../../config/categoryConfig';
import { supabase } from '../../lib/supabaseClient';
import { fetchProductDetailBySlugOrId } from '../../utils/supabaseFetcher';
import './EstimateRequest.css';

const ACCESSORY_OPTIONS = ['걸레받이', '본드', '실리콘', '논슬립', '마감재', '문턱/재료분리대'];
const SITE_TYPES = ['아파트', '빌라', '상가', '사무실', '병원/학원', '공장', '기타'];
const WORK_TYPES = ['시공', '철거만', '철거 후 시공', '상담 후 결정'];
const CONSULTATION_TYPES = ['전화 상담', '방문 상담'];
const DEMOLITION_OPTIONS = [
  '상담 후 결정',
  '철거 필요 (시공 전 기존 바닥 철거)',
  '철거 불필요 (빈 바닥 / 덧방 시공)'
];

export default function EstimateRequest() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { cartItems, updateQuantity, syncAutomaticQuantities, removeFromCart, clearCart } = useEstimateCart();
  const { user: currentUser } = useAuth();
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submittedNo, setSubmittedNo] = useState("");

  // Selected Material from product detail or URL parameter
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  
  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form states - Pre-filled from logged in user
  const [customer, setCustomer] = useState({
    name: '',
    phone: '',
    email: '',
    consultation: '전화 상담'
  });

  const [site, setSite] = useState({
    address: '',
    detailAddress: '',
    preferredDate: '',
    type: '기타',
    workType: '상담 후 결정',
    areaPyeong: '',
    hasElevator: false,
    parkingAvailable: false,
    transportNotes: '',
    demolition: '상담 후 결정'
  });
  
  const [accessories, setAccessories] = useState([]);
  const [extraAccessory, setExtraAccessory] = useState('');
  const [requestMemo, setRequestMemo] = useState('');
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [errors, setErrors] = useState([]);
  const errorsRef = useRef(null);
  useEffect(() => {
    if (errors.length) errorsRef.current?.focus();
  }, [errors]);
  const detailAddressRef = useRef(null);

  const [activeTab, setActiveTab] = useState('전화 상담');

  const ESTIMATE_DRAFT_KEY = 'dk_pending_estimate_inquiry';
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const isSubmittingRef = useRef(false);

  // Save draft before login navigation
  const saveEstimateDraft = () => {
    try {
      const draft = {
        customer,
        site,
        selectedMaterial,
        accessories,
        extraAccessory,
        requestMemo,
        draftSavedAt: Date.now()
      };
      sessionStorage.setItem(ESTIMATE_DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {
      console.error('[EstimateRequest] Failed to save draft:', e);
    }
  };

  // Restore draft from sessionStorage after login or page revisit
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(ESTIMATE_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed) {
          const MAX_DRAFT_AGE_MS = 24 * 60 * 60 * 1000;
          if (parsed.draftSavedAt && (Date.now() - parsed.draftSavedAt > MAX_DRAFT_AGE_MS)) {
            sessionStorage.removeItem(ESTIMATE_DRAFT_KEY);
            return;
          }

          if (parsed.customer) setCustomer(prev => ({ ...prev, ...parsed.customer }));
          if (parsed.site) {
            let wt = parsed.site.workType;
            if (wt === '자재 + 시공' || wt === '자재만 구매') wt = '시공';
            if (wt === '철거 포함' || wt === '철거 + 시공') wt = '철거 후 시공';
            setSite(prev => ({ ...prev, ...parsed.site, workType: wt || prev.workType }));
          }
          if (parsed.selectedMaterial) setSelectedMaterial(parsed.selectedMaterial);
          if (Array.isArray(parsed.accessories)) setAccessories(parsed.accessories);
          if (parsed.extraAccessory !== undefined) setExtraAccessory(parsed.extraAccessory);
          if (parsed.requestMemo !== undefined) setRequestMemo(parsed.requestMemo);
        }
      }
    } catch (e) {
      console.error('[EstimateRequest] Failed to restore draft:', e);
    }
  }, []);

  // Pre-fill customer fields when logged in
  useEffect(() => {
    if (currentUser) {
      setCustomer(prev => ({
        ...prev,
        name: prev.name || currentUser.name || '',
        phone: prev.phone || currentUser.phone || '',
        email: prev.email || currentUser.email || '',
      }));
    }
  }, [currentUser]);

  const isUnselectedRef = useRef(false);
  const lastParamIdRef = useRef(null);

  // Handle selected material from URL param or location.state
  useEffect(() => {
    const paramId = searchParams.get('materialId') || location.state?.materialId || location.state?.selectedProduct?.id;
    const stateProduct = location.state?.selectedProduct || location.state?.selectedMaterial;

    if (paramId && paramId !== lastParamIdRef.current) {
      isUnselectedRef.current = false;
      lastParamIdRef.current = paramId;
    }

    if (!paramId && !stateProduct) {
      return;
    }

    if (isUnselectedRef.current) {
      return;
    }

    let alive = true;

    async function resolveMaterial() {
      let found = null;
      let isNetworkError = false;

      // 1. Primary: Server Query (Supabase DB)
      if (supabase && paramId) {
        try {
          let res = await supabase.from('materials').select('*').or(`id.eq.${paramId},code.eq.${paramId},slug.eq.${paramId}`).maybeSingle();
          if (!res.data && !res.error) {
            res = await supabase.from('products').select('*').or(`id.eq.${paramId},product_code.eq.${paramId},slug.eq.${paramId}`).maybeSingle();
          }

          if (res.error) {
            console.warn('[EstimateRequest] Supabase query network error:', res.error);
            isNetworkError = true;
          } else if (res.data) {
            const p = res.data;
            if (p.is_active === false || p.is_deleted === true || p.status === 'discontinued' || p.status === 'deleted') {
              console.warn('[EstimateRequest] Product is deleted/discontinued on server:', paramId);
              return;
            }

            const candidates = getProductImageCandidates(p);
            found = {
              id: p.id || p.slug,
              code: p.product_code || p.code || '',
              name: formatProductTitle(p),
              brand: getComputedBrand(p),
              category: p.category || (p.categories?.name) || '자재',
              line: p.line || p.description || '',
              spec: p.specs?.size || p.spec || p.size_text || '표준규격',
              thickness: p.thickness || (p.specs?.thickness) || '',
              price: p.price || 0,
              unit: getProductUnit(p),
              thumbnail: candidates[0] || getMaterialImagePath(p) || '/images/no-image.svg'
            };
          }
        } catch (spErr) {
          console.warn('[EstimateRequest] Supabase exception during resolution:', spErr);
          isNetworkError = true;
        }
      } else if (!stateProduct) {
        isNetworkError = true;
      }

      // 2. If stateProduct was passed in location.state
      if (!found && stateProduct && (stateProduct.name || stateProduct.code)) {
        const candidates = getProductImageCandidates(stateProduct);
        found = {
          id: stateProduct.id || stateProduct.product_id,
          code: stateProduct.code || stateProduct.product_code || '',
          name: stateProduct.name || stateProduct.product_name || '',
          brand: stateProduct.brand || '기타',
          category: stateProduct.category || '자재',
          line: stateProduct.line || '',
          spec: stateProduct.spec || stateProduct.selectedSize || '표준규격',
          thickness: stateProduct.thickness || '',
          price: stateProduct.price || 0,
          unit: stateProduct.unit || '평',
          thumbnail: stateProduct.thumbnail || stateProduct.image || candidates[0] || '/images/no-image.svg'
        };
      }

      // 3. Fallback to local catalog lookup via fetchProductDetailBySlugOrId
      if (!found && paramId) {
        try {
          const localItem = await fetchProductDetailBySlugOrId(paramId);
          if (localItem) {
            const candidates = getProductImageCandidates(localItem);
            found = {
              id: localItem.id,
              code: localItem.code || localItem.product_code || '',
              name: formatProductTitle(localItem),
              brand: getComputedBrand(localItem),
              category: localItem.category || '자재',
              line: localItem.line || '',
              spec: localItem.specs?.size || localItem.spec || '표준규격',
              thickness: localItem.thickness || (localItem.specs?.thickness) || '',
              price: localItem.price || 0,
              unit: getProductUnit(localItem),
              thumbnail: candidates[0] || getMaterialImagePath(localItem) || '/images/no-image.svg'
            };
          }
        } catch (e) {
          console.warn('[EstimateRequest] Local fallback lookup error:', e);
        }
      }

      // Set state if query is still alive and not unselected by user
      if (found && alive && !isUnselectedRef.current) {
        setSelectedMaterial(prev => prev && (
          String(prev.id) === String(found.id) || (prev.code && prev.code === found.code && prev.brand === found.brand)
        ) ? { ...found, quantity: prev.quantity } : found);
      }
    }

    resolveMaterial();

    return () => {
      alive = false;
    };
  }, [searchParams, location.state]);

  const handleUnselectMaterial = () => {
    isUnselectedRef.current = true;
    setSelectedMaterial(null);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('materialId');
      return next;
    }, { replace: true });

    if (location.state) {
      location.state.selectedProduct = null;
      location.state.selectedMaterial = null;
      location.state.materialId = null;
    }
    navigate('.', { replace: true, state: {} });
  };

  // Backward compatibility: Map consultation names
  useEffect(() => {
    if (customer.consultation === '문자 상담' || customer.consultation === '카카오톡 상담' || customer.consultation === '카카오톡 1:1 상담') {
      setCustomer(prev => ({ ...prev, consultation: '전화 상담' }));
    }
  }, [customer.consultation]);

  useEffect(() => {
    if (submitSuccess) {
      let initialTab = customer.consultation;
      if (initialTab === '문자 상담' || initialTab === '카카오톡 상담' || initialTab === '카카오톡 1:1 상담') {
        initialTab = '전화 상담';
      }
      setActiveTab(initialTab || '전화 상담');
    }
  }, [submitSuccess, customer.consultation]);

  const handleAddressSearch = async () => {
    try {
      const Postcode = await loadDaumPostcode();
      new Postcode({
        oncomplete: (data) => {
          const fullAddress = data.roadAddress || data.address;
          setSite(prev => ({
            ...prev,
            address: fullAddress
          }));
          
          setTimeout(() => {
            if (detailAddressRef.current) {
              detailAddressRef.current.focus();
            }
          }, 100);
        }
      }).open();
    } catch (err) {
      console.error(err);
      alert('주소찾기 서비스를 불러오지 못했습니다. 직접 주소를 입력해주세요.');
    }
  };

  // Auto-recommend accessories based on cart items (disabled when ACCESSORIES_ENABLED is false)
  useEffect(() => {
    if (!ACCESSORIES_ENABLED) return;
    if (cartItems.length > 0) {
      const cats = cartItems.map(item => item.category);
      if (cats.includes('데코타일') || cats.includes('장판')) {
        setAccessories(prev => {
          const recommended = new Set(prev);
          recommended.add('걸레받이');
          recommended.add('본드');
          recommended.add('실리콘');
          recommended.add('마감재');
          return Array.from(recommended);
        });
      }
    }
  }, [cartItems]);

  const handleWorkTypeChange = (newType) => {
    setSite(prev => {
      let updatedDemolition = prev.demolition;
      if (newType === '시공') {
        updatedDemolition = '철거 불필요 (빈 바닥 / 덧방 시공)';
      } else if (newType === '철거만' || newType === '철거 후 시공') {
        updatedDemolition = '철거 필요 (시공 전 기존 바닥 철거)';
      } else {
        updatedDemolition = '상담 후 결정';
      }
      return {
        ...prev,
        workType: newType,
        demolition: updatedDemolition
      };
    });
  };

  const getAreaLabel = () => {
    switch (site.workType) {
      case '철거만': return '철거 예정 평수 (선택)';
      case '철거 후 시공': return '시공 / 철거 예정 평수 (선택)';
      case '상담 후 결정': return '대략적인 평수 (선택)';
      case '시공':
      default: return '시공 예정 평수 (선택)';
    }
  };

  const getDateLabel = () => {
    switch (site.workType) {
      case '철거만': return '철거 희망일 (선택)';
      case '철거 후 시공': return '공사 희망일 (선택)';
      case '상담 후 결정': return '희망 일정 (선택)';
      case '시공':
      default: return '시공 희망일 (선택)';
    }
  };

  const handleQtyChange = (itemId, newQty) => {
    let qty = parseFloat(newQty);
    if (isNaN(qty)) qty = 0;
    if (selectedMaterial && String(itemId) === String(selectedMaterial.id)) {
      setSelectedMaterial(prev => ({ ...prev, quantity: qty }));
    } else {
      updateQuantity(itemId, qty, { isManual: true });
    }
  };

  const handleAreaChange = (value) => {
    setSite(prev => ({ ...prev, areaPyeong: value }));
    const area = Number(value);
    if (area > 0 && area <= 1000) syncAutomaticQuantities(area);
  };

  const handleGoToLogin = () => {
    saveEstimateDraft();
    const currentPath = location.pathname + location.search;
    navigate(`/login?redirect=${encodeURIComponent(currentPath)}`);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmittingRef.current || isSubmitting) return;

    const errs = [];
    if (!customer.name.trim()) errs.push('이름 또는 업체명을 입력해 주세요.');
    if (!customer.phone.trim()) errs.push('연락처를 입력해 주세요.');
    if (customer.email.trim() && !/^[^\s@]+@[^\s@]+$/.test(customer.email.trim())) {
      errs.push('이메일 주소를 확인해 주세요.');
    }
    if (!site.address.trim()) errs.push('현장 지역을 입력해 주세요.');
    const area = Number(site.areaPyeong);
    if (site.areaPyeong && (!Number.isFinite(area) || area <= 0 || area > 1000)) {
      errs.push('평수는 0보다 크고 1,000 이하로 입력해 주세요.');
    }
    if (currentUser && !agreePrivacy) errs.push('개인정보 수집 및 상담 목적 이용에 동의해 주세요.');
    if (errs.length) {
      setErrors(errs);
      return;
    }
    setErrors([]);

    if (!currentUser) {
      handleGoToLogin();
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      let finalPreferredDate = site.preferredDate;
      if (!finalPreferredDate) {
        finalPreferredDate = null;
      }

      let selectedItems = cartItems.map(item => ({
        product_id: item.productId || item.product_id || item.id,
        category: item.category || null,
        brand: item.brand || null,
        product_code: item.code || null,
        code: item.code || null,
        product_name: item.name || "",
        spec: item.selectedSize || item.spec || null,
        quantity: item.quantity || 1,
        unit: item.unit || '평',
        unit_price: item.price || 0,
        supply_amount: Math.round((item.price || 0) * (item.quantity || 1))
      }));

      if (selectedMaterial) {
        const exists = selectedItems.some(i => String(i.product_id) === String(selectedMaterial.id));
        if (!exists) {
          selectedItems.unshift({
            product_id: selectedMaterial.id,
            category: selectedMaterial.category || null,
            brand: selectedMaterial.brand || null,
            product_code: selectedMaterial.code || null,
            code: selectedMaterial.code || null,
            product_name: selectedMaterial.name || "",
            spec: selectedMaterial.spec || null,
            quantity: selectedMaterial.quantity || defaultQuantity,
            unit: selectedMaterial.unit || '평',
            unit_price: selectedMaterial.price || 0,
            supply_amount: Math.round((selectedMaterial.price || 0) * (selectedMaterial.quantity || defaultQuantity))
          });
        }
      }

      const mappedConsultation = (customer.consultation === '문자 상담' || customer.consultation === '카카오톡 상담' || customer.consultation === '카카오톡 1:1 상담') ? '전화 상담' : (customer.consultation || '전화 상담');

      let extraDetails = [];
      if (mappedConsultation) extraDetails.push(`[상담 방식: ${mappedConsultation}]`);
      if (site.demolition) extraDetails.push(`[기존 바닥 철거: ${site.demolition}]`);
      if (site.transportNotes?.trim()) extraDetails.push(`[양중/운반 특이사항: ${site.transportNotes.trim()}]`);
      if (site.hasElevator) extraDetails.push(`[엘리베이터: 있음]`);
      if (site.parkingAvailable) extraDetails.push(`[주차 가능 여부: 가능]`);

      const fullMemo = [extraDetails.join(' '), requestMemo?.trim()].filter(Boolean).join('\n\n');

      const payload = {
        customer_type: null,
        customer_name: customer.name.trim(),
        phone: customer.phone.trim(),
        email: customer.email.trim() || null,
        site_address: site.address.trim(),
        site_detail_address: site.detailAddress || null,
        preferred_date: finalPreferredDate,
        consultation_type: mappedConsultation,
        site_type: site.type,
        work_type: site.workType,
        area_pyeong: site.areaPyeong ? Number(site.areaPyeong) : null,
        has_elevator: site.hasElevator,
        parking_available: site.parkingAvailable,
        accessory_options: accessories,
        extra_accessory_text: extraAccessory || null,
        request_memo: fullMemo,
        subtotal: 0,
        total: 0,
        selected_items: selectedItems
      };

      const inquiryData = await createEstimateInquiry(payload);

      const estNo = inquiryData.estimate_no || (inquiryData.id ? inquiryData.id.substring(0, 8).toUpperCase() : 'EST-' + Date.now());
      sendOrderNotification({
        order_no: `[견적문의] ${estNo}`,
        customer_name: customer.name,
        company_name: '',
        phone: customer.phone,
        email: customer.email || '',
        address: site.address || '주소 정보 없음',
        address_detail: site.detailAddress || '',
        memo: payload.request_memo,
        delivery_request_date: finalPreferredDate || '',
        payment_method: '견적 상담',
        payment_status: '견적문의 접수',
        status: '접수완료',
        total_amount: 0,
        order_items: (selectedItems || []).map(item => ({
          product_name: item.name || item.product_name || '자재',
          product_code: item.code || item.product_code || '-',
          brand: item.brand || '',
          spec: item.spec || item.selectedSize || '-',
          unit: item.unit || '평',
          quantity: item.quantity || 1,
          unit_price: 0,
          image_url: item.image || item.thumbnail || ''
        })),
        created_at: new Date().toISOString()
      }, 'admin').catch(e => console.warn('[Estimate Notification Exception]:', e));

      sessionStorage.removeItem(ESTIMATE_DRAFT_KEY);

      setSubmittedNo(estNo);
      setSubmitSuccess(true);
      clearCart();
      window.scrollTo(0, 0);

    } catch (err) {
      console.error('[EstimateRequest] 견적문의 저장 실패:', err.code || err.name);

      if (err.message && err.message.includes('UNAUTHORIZED')) {
        saveEstimateDraft();
        setShowLoginPrompt(true);
      } else {
        setErrors(['견적문의 저장 중 문제가 발생했습니다. 작성 내용은 안전하게 유지되어 있습니다. 다시 시도해 주세요.']);
      }
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (submitSuccess) {
    return (
      <MainLayout>
        <div className="container" style={{ paddingBottom: '100px' }}>
          <div className="est-success-card">
            <div className="success-icon-wrapper">
              <CheckCircle size={40} />
            </div>
            <h2 className="success-title">견적문의가 정상 접수되었습니다</h2>
            <p className="success-subtitle">
              담당자가 확인 후 연락드리겠습니다.
            </p>
            <div className="success-receipt">
              접수번호: {submittedNo}
            </div>

            <div className="consult-section-title">상담 방법 선택 및 안내</div>

            <div className="consult-cards-grid">
              <div 
                className={`consult-card ${activeTab === '전화 상담' ? 'active' : ''}`}
                onClick={() => setActiveTab('전화 상담')}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setActiveTab('전화 상담'); }}
                role="button"
                aria-pressed={activeTab === '전화 상담'}
              >
                <Phone className="card-icon" size={24} />
                <span className="consult-card-title">전화 상담</span>
                <span className="consult-card-desc">빠르고 직관적인 유선 상담</span>
              </div>

              <div 
                className={`consult-card ${activeTab === '방문 상담' ? 'active' : ''}`}
                onClick={() => setActiveTab('방문 상담')}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setActiveTab('방문 상담'); }}
                role="button"
                aria-pressed={activeTab === '방문 상담'}
              >
                <MapPin className="card-icon" size={24} />
                <span className="consult-card-title">방문 상담</span>
                <span className="consult-card-desc">사무실 직접 방문 및 대면 상담</span>
              </div>
            </div>

            <div className="active-details-box">
              {activeTab === '전화 상담' && (
                <>
                  <div className="details-header">
                    <div className="details-title-row">
                      <Phone size={20} color="var(--primary)" />
                      <h4>전화 상담</h4>
                    </div>
                    <p className="details-desc">동경바닥재 담당자와 유선으로 전문 상담을 받으실 수 있습니다.</p>
                  </div>
                  <ul className="details-content-list">
                    <li className="details-content-item">
                      <span className="label">대표전화</span>
                      <span className="value" style={{ fontSize: '16px', fontWeight: '700', color: 'var(--point-gold)' }}>{OFFICE_PHONE}</span>
                    </li>
                  </ul>
                  <div className="details-action-buttons">
                    <a href={`tel:${OFFICE_PHONE}`} className="btn-detail-phone">
                      📞 동경바닥재 전화하기
                    </a>
                  </div>
                </>
              )}

              {activeTab === '방문 상담' && (
                <>
                  <div className="details-header">
                    <div className="details-title-row">
                      <MapPin size={20} color="var(--point-gold)" />
                      <h4>방문 상담</h4>
                    </div>
                    <p className="details-desc">실물 샘플북 확인 및 대면 상담을 원하시는 경우 사무실 방문 전 전화로 방문 시간을 조율해 주세요.</p>
                  </div>
                  <ul className="details-content-list">
                    <li className="details-content-item">
                      <span className="label">사무실 주소</span>
                      <span className="value">{OFFICE_ADDRESS}</span>
                    </li>
                    <li className="details-content-item">
                      <span className="label">대표전화</span>
                      <span className="value">{OFFICE_PHONE}</span>
                    </li>
                  </ul>
                  <div className="details-action-buttons">
                    <a href={`tel:${OFFICE_PHONE}`} className="btn-detail-phone">
                      📞 방문 전 전화하기
                    </a>
                    <a 
                      href={NAVER_MAP_URL} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="btn-detail-map"
                    >
                      🗺️ 네이버 지도 보기
                    </a>
                  </div>
                </>
              )}
            </div>

            <div className="success-footer-actions">
              <button 
                className="btn-secondary" 
                onClick={() => navigate('/')}
                style={{
                  padding: '12px 24px',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155'
                }}
              >
                🏠 홈으로 가기
              </button>
              <button 
                className="btn-primary" 
                onClick={() => navigate('/mypage')}
                style={{
                  padding: '12px 24px',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none'
                }}
              >
                📋 내 문의내역 확인하기
              </button>
              <button 
                className="btn-primary" 
                onClick={() => navigate('/materials')}
                style={{
                  padding: '12px 24px',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  backgroundColor: 'var(--point-gold)',
                  color: '#ffffff',
                  border: 'none'
                }}
              >
                📦 자재 더 둘러보기
              </button>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  const pyeongVal = parseFloat(site.areaPyeong);
  const defaultQuantity = (!isNaN(pyeongVal) && pyeongVal > 0) ? (pyeongVal > 1000 ? 1000 : pyeongVal) : 1;

  // Active items for review / display
  const allDisplayItems = [...cartItems];
  if (selectedMaterial && !allDisplayItems.some(i => String(i.id) === String(selectedMaterial.id))) {
    allDisplayItems.unshift({
      ...selectedMaterial,
      quantity: selectedMaterial.quantity || defaultQuantity
    });
  }

  return (
    <MainLayout className="estimate-request-content">
      <SEO 
        title="견적문의 | 동경바닥재"
        description="원하는 자재와 현장 정보를 입력해 주시면 동경바닥재 담당자가 확인 후 맞춤 견적을 안내해 드립니다."
        canonical="https://dkfloor.co.kr/estimate"
      />
      <div className="container est-page">
        {/* Page Header */}
        <div className="est-header">
          <h1>견적문의</h1>
          <p>이름, 연락처, 현장 지역만 적어 주세요. 자재나 평수를 몰라도 상담할 수 있어요.</p>
          <a className="quote-phone" href={`tel:${OFFICE_PHONE}`}><Phone size={16} aria-hidden="true" /> 바로 전화 문의</a>
        </div>

        {/* Selected Material Banner (if navigated from product detail) */}
        {selectedMaterial && (
          <div className="selected-material-banner-card">
            <div className="selected-material-header">
              <div className="selected-material-title-badge">
                <CheckCircle size={18} />
                <span>선택한 상담 자재</span>
              </div>
              <button 
                type="button" 
                className="btn-unselect-material"
                onClick={handleUnselectMaterial}
                title="선택 자재 변경/해제"
              >
                <X size={15} />
                <span>선택 해제</span>
              </button>
            </div>
            
            <div className="selected-material-body">
              {selectedMaterial.thumbnail && (
                <img 
                  src={selectedMaterial.thumbnail} 
                  alt={selectedMaterial.name} 
                  className="selected-material-thumb"
                />
              )}
              <div className="selected-material-details">
                <div className="selected-material-brand-tag">
                  {selectedMaterial.brand} {selectedMaterial.category ? `· ${selectedMaterial.category}` : ''} {selectedMaterial.line ? `· ${selectedMaterial.line}` : ''}
                </div>
                <h4 className="selected-material-name">{selectedMaterial.name}</h4>
                
                <div className="selected-material-meta">
                  {selectedMaterial.code && <span className="meta-pill">코드: {selectedMaterial.code}</span>}
                  {selectedMaterial.spec && <span className="meta-pill">규격: {selectedMaterial.spec}</span>}
                  {selectedMaterial.thickness && <span className="meta-pill">두께: {selectedMaterial.thickness}</span>}
                </div>
              </div>
            </div>
            <div className="selected-material-notice">
              💡 선택한 자재는 문의에 자동으로 포함돼요.
            </div>
          </div>
        )}

        <form className="est-form quote-quick-form" onSubmit={handleSubmit} noValidate>
          <section className="form-section" aria-labelledby="quote-basic-heading">
            <div className="section-title-wrap">
              <User size={20} className="sec-icon" aria-hidden="true" />
              <h2 id="quote-basic-heading">기본 정보</h2>
            </div>
            <div className="form-row">
              <div className="form-group half">
                <label htmlFor="quote-name">이름 또는 업체명 <span className="req">*</span></label>
                <input id="quote-name" type="text" autoComplete="name" required value={customer.name}
                  onChange={e => setCustomer({ ...customer, name: e.target.value })} placeholder="예: 홍길동" />
              </div>
              <div className="form-group half">
                <label htmlFor="quote-phone">연락처 <span className="req">*</span></label>
                <input id="quote-phone" type="tel" autoComplete="tel" required value={customer.phone}
                  onChange={e => setCustomer({ ...customer, phone: e.target.value })} placeholder="010-0000-0000" />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="quote-region">현장 지역 <span className="req">*</span></label>
              <input id="quote-region" type="text" required value={site.address}
                onChange={e => setSite({ ...site, address: e.target.value })} placeholder="예: 서울 강동구 길동" />
              <small className="quote-help">정확한 주소를 몰라도 동네까지만 적으면 돼요.</small>
            </div>
            <div className="form-row">
              <div className="form-group half">
                <label htmlFor="quote-work">어떤 작업이 필요하세요?</label>
                <select id="quote-work" value={site.workType} onChange={e => handleWorkTypeChange(e.target.value)}>
                  {WORK_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-group half">
                <label htmlFor="quote-area">{getAreaLabel()}</label>
                <div className="input-with-unit">
                  <input id="quote-area" type="number" step="any" inputMode="decimal" value={site.areaPyeong}
                    onChange={e => handleAreaChange(e.target.value)} placeholder="예: 25" />
                  <span>평</span>
                </div>
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="quote-memo">요청사항 (선택)</label>
              <textarea id="quote-memo" className="est-textarea" rows={3} value={requestMemo}
                onChange={e => setRequestMemo(e.target.value)} placeholder="예: 거실 장판 교체, 자재 추천도 받고 싶어요" />
            </div>
          </section>

          <details className="form-section quote-optional">
            <summary>자재 고르기 (선택){allDisplayItems.length > 0 && ` · ${allDisplayItems.length}개`}</summary>
            <div className="quote-optional-body">
              <div className="section-header-row">
                <div className="section-title-wrap">
                  <Layers size={20} className="sec-icon" />
                  <h3>자재 선택</h3>
                </div>
                <button type="button" className="btn-add-material-primary" onClick={() => setIsModalOpen(true)}>
                  <Plus size={16} /> 자재 검색 및 추가
                </button>
              </div>

              {allDisplayItems.length === 0 ? (
                <p className="quote-help">자재를 아직 고르지 않아도 접수할 수 있어요.</p>
              ) : (
                <div className="est-items-container">
                  {allDisplayItems.map(item => {
                    const thumb = item.thumbnail || item.image || '/images/no-image.svg';
                    return (
                      <div key={item.id} className="est-inquiry-item-card">
                        <img src={thumb} alt={item.name} className="inquiry-item-thumb" />
                        <div className="inquiry-item-info">
                          <div className="inquiry-item-brand">{item.brand || '브랜드'}</div>
                          <strong className="inquiry-item-name">{item.name}</strong>
                          <div className="inquiry-item-specs">
                            {item.code && <span className="spec-tag">코드: {item.code}</span>}
                            {item.spec && <span className="spec-tag">규격: {item.spec}</span>}
                            {item.thickness && <span className="spec-tag">두께: {item.thickness}</span>}
                          </div>
                        </div>
                        
                        <div className="inquiry-item-qty-wrap">
                          <div className="qty-control-box">
                            <button 
                              type="button" 
                              onClick={() => handleQtyChange(item.id, Math.max(1, (item.quantity || 1) - 1))}
                              aria-label="수량 감소"
                            >
                              <Minus size={14}/>
                            </button>
                            <input 
                              type="number" 
                              step="any" 
                              value={item.quantity === 0 ? '' : item.quantity} 
                              onChange={(e) => handleQtyChange(item.id, e.target.value)}
                              onBlur={(e) => {
                                let val = parseFloat(e.target.value);
                                if (isNaN(val) || val <= 0) val = 1;
                                else if (val > 1000) val = 1000;
                                else val = Math.round(val * 100) / 100;
                                handleQtyChange(item.id, val);
                              }}
                              aria-label="수량 입력"
                            />
                            <button 
                              type="button" 
                              onClick={() => handleQtyChange(item.id, (item.quantity || 1) + 1)}
                              aria-label="수량 증가"
                            >
                              <Plus size={14}/>
                            </button>
                          </div>
                          <span className="qty-unit-txt">{item.unit || '평'}</span>
                        </div>

                        <button 
                          type="button" 
                          className="btn-delete-inquiry-item" 
                          onClick={() => {
                            if (selectedMaterial && String(item.id) === String(selectedMaterial.id)) {
                              handleUnselectMaterial();
                            } else {
                              removeFromCart(item.id);
                            }
                          }}
                          title="삭제"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {!HIDE_SUB_MATERIALS && (
                <div className="sub-materials-wrap" style={{ marginTop: '32px' }}>
                  <h4>부자재 추천 (선택)</h4>
                  <p className="sub-materials-desc">필요한 부자재를 체크하시면 현장에 맞는 소요량을 함께 산정해 드립니다.</p>
                  <div className="accessory-grid">
                    {ACCESSORY_OPTIONS.map(opt => (
                      <label key={opt} className="checkbox-label acc-label">
                        <input 
                          type="checkbox" 
                          checked={accessories.includes(opt)} 
                          onChange={(e) => {
                            if (e.target.checked) setAccessories([...accessories, opt]);
                            else setAccessories(accessories.filter(a => a !== opt));
                          }} 
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                  <input 
                    type="text" 
                    value={extraAccessory} 
                    onChange={e => setExtraAccessory(e.target.value)} 
                    placeholder="기타 부자재 직접 입력" 
                    className="extra-acc-input" 
                  />
                </div>
              )}
            </div>
          </details>

          <details className="form-section quote-optional">
            <summary>상세 주소·희망일 등 (선택)</summary>
            <div className="quote-optional-body">
              <div className="form-group">
                <label htmlFor="quote-detail-address">상세 주소 (선택)</label>
                <input id="quote-detail-address" type="text" ref={detailAddressRef} value={site.detailAddress}
                  onChange={e => setSite({ ...site, detailAddress: e.target.value })} placeholder="동·호수 또는 층수" />
                <button type="button" className="quote-address-lookup" onClick={handleAddressSearch}>도로명 주소 찾기</button>
              </div>
              <div className="form-group">
                <label htmlFor="quote-email">이메일 (선택)</label>
                <input 
                  type="email" id="quote-email" autoComplete="email" 
                  value={customer.email} 
                  onChange={e => setCustomer({...customer, email: e.target.value})} 
                  placeholder="example@email.com" 
                />
              </div>

              <div className="form-group">
                <label>희망 상담 방식 (선택)</label>
                <div className="radio-group">
                  {CONSULTATION_TYPES.map(t => (
                    <label key={t} className="radio-label">
                      <input 
                        type="radio" name="quote-consultation" 
                        checked={customer.consultation === t} 
                        onChange={() => setCustomer({...customer, consultation: t})} 
                      />
                      {t}
                    </label>
                  ))}
                </div>
              </div>
              <div className="form-row">
                <div className="form-group half">
                  <label htmlFor="quote-site-type">현장 유형 (선택)</label>
                  <select id="quote-site-type" value={site.type} onChange={e => setSite({...site, type: e.target.value})}>
                    {SITE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="form-group half">
                  <label htmlFor="quote-date">{getDateLabel()}</label>
                  <input 
                    type="date" id="quote-date" 
                    value={site.preferredDate} 
                    onChange={e => setSite({...site, preferredDate: e.target.value})} 
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="quote-demolition">기존 바닥 철거 여부 (선택)</label>
                <select 
                  id="quote-demolition" value={site.demolition} 
                  onChange={e => setSite({...site, demolition: e.target.value})}
                >
                  {DEMOLITION_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
                {site.workType === '시공' && (
                  <span style={{ fontSize: '12px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                    ※ 시공 견적으로 바닥 철거가 함께 필요한 경우 '철거 후 시공'을 선택해 주세요.
                  </span>
                )}
                {site.workType === '철거만' && (
                  <span style={{ fontSize: '12px', color: '#2563eb', marginTop: '4px', display: 'block' }}>
                    ※ 기존 바닥 철거 전용 견적으로 접수되며 현장 맞춤 상담을 안내해 드립니다.
                  </span>
                )}
              </div>

              <div className="form-row">
                <div className="form-group half checkbox-group">
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={site.hasElevator} 
                      onChange={e => setSite({...site, hasElevator: e.target.checked})} 
                    />
                    엘리베이터 있음
                  </label>
                </div>
                <div className="form-group half checkbox-group">
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={site.parkingAvailable} 
                      onChange={e => setSite({...site, parkingAvailable: e.target.checked})} 
                    />
                    주차 가능
                  </label>
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '12px' }}>
                <label htmlFor="quote-transport">양중 및 운반 관련 정보 (선택)</label>
                <input 
                  type="text" 
                  id="quote-transport" value={site.transportNotes} 
                  onChange={e => setSite({...site, transportNotes: e.target.value})} 
                  placeholder="예: 계단 3층 운반 필요, 사다리차 진입 가능 여부, 주차장 거리 등" 
                />
              </div>

            </div>
          </details>

          {errors.length > 0 && (
            <div className="est-errors" ref={errorsRef} tabIndex={-1} role="alert">
              <ul>{errors.map(e => <li key={e}>{e}</li>)}</ul>
            </div>
          )}

          {currentUser ? (
            <div className="privacy-consent">
              <label className="checkbox-label">
                <input type="checkbox" checked={agreePrivacy} required
                  onChange={e => setAgreePrivacy(e.target.checked)} />
                개인정보 수집 및 상담 목적 이용에 동의합니다. (필수)
              </label>
            </div>
          ) : (
            <p className="quote-help">접수는 로그인 후 완료돼요. 로그인해도 작성한 내용은 그대로 남아요.</p>
          )}
          <div className="est-actions">
            <button type="submit" className="btn-primary btn-submit" disabled={isSubmitting}>
              {isSubmitting ? '접수 중…' : currentUser ? '견적문의 접수하기' : '로그인하고 접수하기'}
            </button>
          </div>
        </form>
      </div>

      {isModalOpen && (
        <MaterialSearchModal 
          onClose={() => setIsModalOpen(false)} 
          defaultQuantity={defaultQuantity}
        />
      )}

      {showLoginPrompt && (
        <div className="est-modal-overlay">
          <div className="est-modal-card">
            <div className="est-modal-header">
              <h3>로그인 안내</h3>
            </div>
            <div className="est-modal-body">
              <p>작성하신 견적문의 내용을 안전하게 저장하고 상담을 접수하기 위해 로그인이 필요합니다.</p>
              <small>로그인 후 작성 내용이 복원됩니다. 동의 후 접수해 주세요.</small>
            </div>
            <div className="est-modal-actions">
              <button type="button" className="btn-modal-login" onClick={handleGoToLogin}>
                로그인하기
              </button>
              <button type="button" className="btn-modal-continue" onClick={() => setShowLoginPrompt(false)}>
                계속 작성하기
              </button>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
