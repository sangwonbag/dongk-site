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
import { loadDaumPostcode } from '../../utils/loadDaumPostcode';
import { getComputedBrand, formatProductTitle, getProductUnit } from '../../utils/brandUtils';
import { getMaterialImagePath } from '../../utils/materialImageResolver';
import { getProductImageCandidates } from '../../utils/productImageResolver';
import SEO from '../../components/seo/SEO';
import { HIDE_SUB_MATERIALS, ACCESSORIES_ENABLED } from '../../config/categoryConfig';
import { fetchProductDetailBySlugOrId } from '../../utils/supabaseFetcher';
import GuestQuoteLink from '../MyPage/GuestQuoteLink';
import { QUOTE_QUANTITY_ERROR, validQuoteQuantity, stepQuoteQuantity, quoteItem, seedQuoteItems, mergeQuoteItems, quotePayloadItems } from '../../utils/quickOrder.mjs';
import { quoteArea, afterMeasurementChange } from '../../utils/quoteHandoff.mjs';
import './EstimateRequest.css';

const ACCESSORY_OPTIONS = ['걸레받이', '본드', '실리콘', '논슬립', '마감재', '문턱/재료분리대'];
const SITE_TYPES = ['아파트', '빌라', '상가', '사무실', '병원/학원', '공장', '기타'];
const WORK_TYPES = ['자재만 구매', '시공', '철거만', '철거 후 시공', '상담 후 결정'];
const CONSULTATION_TYPES = ['전화 상담', '방문 상담'];
const DEMOLITION_OPTIONS = [
  '상담 후 결정',
  '철거 필요 (시공 전 기존 바닥 철거)',
  '철거 불필요 (빈 바닥 / 덧방 시공)'
];

export default function EstimateRequest() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { cartItems } = useEstimateCart();
  const { user: currentUser } = useAuth();
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submittedNo, setSubmittedNo] = useState("");
  const [receipt, setReceipt] = useState(null);

  const [quoteItems, setQuoteItems] = useState(() => seedQuoteItems(location.state, cartItems));
  const [materialLoading, setMaterialLoading] = useState(false);
  const [materialError, setMaterialError] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(Boolean(location.state?.requestMemo || ["자재만 구매", "시공", "철거만", "철거 후 시공"].includes(location.state?.workType)));
  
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
    workType: WORK_TYPES.includes(location.state?.workType) ? location.state.workType : location.state?.fromCart ? '자재만 구매' : '상담 후 결정',
    areaPyeong: quoteArea(location.state?.areaPyeong),
    hasElevator: false,
    parkingAvailable: false,
    transportNotes: '',
    demolition: '상담 후 결정'
  });
  
  const [accessories, setAccessories] = useState([]);
  const [extraAccessory, setExtraAccessory] = useState('');
  const [requestMemo, setRequestMemo] = useState(() => String(location.state?.requestMemo || '').slice(0, 2000));
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [errors, setErrors] = useState([]);
  const errorsRef = useRef(null);
  useEffect(() => {
    if (errors.length) errorsRef.current?.focus();
  }, [errors]);
  const detailAddressRef = useRef(null);

  const [activeTab, setActiveTab] = useState('전화 상담');

  const honeypotRef = useRef(null);
  const lastAttemptRef = useRef(0);
  const isSubmittingRef = useRef(false);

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

  // Explicit navigation state is authoritative for a chosen variant and quantity.
  // Only legacy URL-only links need a catalogue lookup.
  const materialId = searchParams.get("materialId") || location.state?.materialId;
  const hasStateSelection = Boolean(location.state?.selectedProduct || location.state?.selectedMaterial || Array.isArray(location.state?.quoteItems) || location.state?.fromCart);
  const materialLookupRef = useRef(null);
  useEffect(() => {
    if (!materialId || hasStateSelection || materialLookupRef.current === materialId) return;
    let alive = true;
    setMaterialLoading(true);
    setMaterialError("");
    fetchProductDetailBySlugOrId(materialId).then(item => {
      if (!alive) return;
      if (!item || item.active === false || item.is_active === false) throw new Error("unavailable");
      const selected = quoteItem({
        ...item, name: formatProductTitle(item), brand: getComputedBrand(item),
        unit: getProductUnit(item), thumbnail: getProductImageCandidates(item)[0] || getMaterialImagePath(item)
      });
      setQuoteItems(prev => mergeQuoteItems(prev, [selected]));
      materialLookupRef.current = materialId;
    }).catch(() => { if (alive) setMaterialError("선택한 자재를 불러오지 못했습니다. 자재 검색에서 추가하거나 자재 없이 문의할 수 있어요."); })
      .finally(() => { if (alive) setMaterialLoading(false); });
    return () => { alive = false; };
  }, [materialId, hasStateSelection]);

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
    if (quoteItems.length > 0) {
      const cats = quoteItems.map(item => item.category);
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
  }, [quoteItems]);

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
      case '자재만 구매': return '필요 면적 (선택)';
      case '철거만': return '철거 예정 평수 (선택)';
      case '철거 후 시공': return '시공 / 철거 예정 평수 (선택)';
      case '상담 후 결정': return '대략적인 평수 (선택)';
      case '시공':
      default: return '시공 예정 평수 (선택)';
    }
  };

  const getDateLabel = () => {
    switch (site.workType) {
      case '자재만 구매': return '희망 수령일 (선택)';
      case '철거만': return '철거 희망일 (선택)';
      case '철거 후 시공': return '공사 희망일 (선택)';
      case '상담 후 결정': return '희망 일정 (선택)';
      case '시공':
      default: return '시공 희망일 (선택)';
    }
  };

  const clearOriginalCalculation = () => setRequestMemo(memo => afterMeasurementChange(location.state, memo));
  const handleQtyChange = (id, value) => {
    if (location.state?.quoteItems?.[0]?.id === id) clearOriginalCalculation();
    // Keep the exact input visible until it passes validation.
    setQuoteItems(prev => prev.map(item => item.id === id ? { ...item, quantity: value, isManualQty: true } : item));
  };
  const handleAreaChange = (value) => {
    clearOriginalCalculation();
    setSite(prev => ({ ...prev, areaPyeong: value }));
  };
  const addQuoteItem = item => setQuoteItems(prev => mergeQuoteItems(prev, [item]));
  const removeQuoteItem = id => {
    if (location.state?.quoteItems?.[0]?.id === id) clearOriginalCalculation();
    setQuoteItems(prev => prev.filter(item => item.id !== id));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmittingRef.current || isSubmitting || materialLoading) return;

    const errs = [];
    if (quoteItems.some(item => !validQuoteQuantity(item.quantity))) errs.push(QUOTE_QUANTITY_ERROR);
    if (!customer.name.trim()) errs.push('이름 또는 업체명을 입력해 주세요.');
    if (!customer.phone.trim()) errs.push('연락처를 입력해 주세요.');
    else if (!/^[+\d()\s-]{7,30}$/.test(customer.phone.trim()) || customer.phone.replace(/\D/g, '').length < 7) errs.push('연락처를 확인해 주세요.');
    if (customer.email.trim() && !/^[^\s@]+@[^\s@]+$/.test(customer.email.trim())) {
      errs.push('이메일 주소를 확인해 주세요.');
    }
    if (!site.address.trim()) errs.push('현장 지역을 입력해 주세요.');
    const area = Number(site.areaPyeong);
    if (site.areaPyeong && (!Number.isFinite(area) || area <= 0 || area > 1000)) {
      errs.push('평수는 0보다 크고 1,000 이하로 입력해 주세요.');
    }
    if (!agreePrivacy) errs.push('개인정보 수집 및 상담 목적 이용에 동의해 주세요.');
    if (errs.length) {
      if (site.areaPyeong && (!Number.isFinite(area) || area <= 0 || area > 1000)) setDetailsOpen(true);
      setErrors(errs);
      return;
    }
    setErrors([]);

    if (honeypotRef.current?.value) { setErrors(['접수 내용을 다시 확인해 주세요.']); return; }
    if (Date.now() - lastAttemptRef.current < 3000) { setErrors(['잠시 후 다시 시도해 주세요.']); return; }
    lastAttemptRef.current = Date.now();

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      let finalPreferredDate = site.preferredDate;
      if (!finalPreferredDate) {
        finalPreferredDate = null;
      }

      const selectedItems = quotePayloadItems(quoteItems);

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
      // 관리자 알림은 문의 저장 시 생성되는 서버 발송 대기열에서 처리합니다.

      setReceipt(inquiryData);
      setSubmittedNo(estNo);
      setSubmitSuccess(true);
      window.scrollTo(0, 0);

    } catch (err) {
      console.error('[EstimateRequest] 견적문의 저장 실패:', err.code || err.name);

      setErrors(['견적문의 저장 중 문제가 발생했습니다. 작성 내용은 현재 화면에 유지되어 있습니다. 잠시 후 다시 시도해 주세요.']);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (submitSuccess) {
    return (
      <MainLayout hideFloatingContact>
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

            {receipt?.linked ? (
              <div className="quote-receipt-next">
                <p>담당자가 확정하면 마이페이지에서 견적을 확인하고 결제를 진행할 수 있어요.</p>
                <button type="button" onClick={() => navigate('/mypage/estimates?quote=' + encodeURIComponent(receipt.id))}>내 견적 확인하기</button>
              </div>
            ) : <GuestQuoteLink receipt={receipt} />}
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

  const defaultQuantity = 1; // Do not equate floor area with rolls, boxes or individual items.

  const allDisplayItems = quoteItems;

  return (
    <MainLayout className="estimate-request-content" hideFloatingContact>
      <SEO 
        title="무료 견적문의 | 동경바닥재"
        description="원하는 자재와 현장 정보를 입력해 주시면 동경바닥재 담당자가 확인 후 무료 맞춤 견적을 안내해 드립니다."
        canonical="https://dkfloor.co.kr/estimate"
      />
      <div className="container est-page">
        {currentUser?.isLoggedIn && <GuestQuoteLink />}
        {/* Page Header */}
        <div className="est-header">
          <h1>무료 견적문의</h1>
          {quoteItems.length > 0 && (
            <div className="quote-selection-summary" aria-live="polite">
              <strong>{site.workType}</strong>
              <span>{quoteItems[0].code || quoteItems[0].name} · {quoteItems[0].quantity} {quoteItems[0].unit === 'BOX' ? '박스' : quoteItems[0].unit}
                {quoteItems.length > 1 && ` 외 ${quoteItems.length - 1}종`}</span>
              <a href="#quote-selection">수량 수정·자재 추가</a>
            </div>
          )}
          <p>로그인 없이 이름, 연락처, 현장 지역만 입력해 무료 견적을 신청하세요. 자재나 평수를 몰라도 상담받을 수 있어요.</p>
          <a className="quote-phone" href={`tel:${OFFICE_PHONE}`}><Phone size={16} aria-hidden="true" /> 바로 전화 문의</a>
        </div>

        <form className="est-form quote-quick-form" onSubmit={handleSubmit} noValidate>
          <div hidden aria-hidden="true"><label htmlFor="quote-website">웹사이트 (입력하지 마세요)</label><input id="quote-website" name="website_confirm" ref={honeypotRef} tabIndex={-1} autoComplete="off" /></div>
          <section className="form-section" aria-labelledby="quote-basic-heading">
            <div className="section-title-wrap">
              <User size={20} className="sec-icon" aria-hidden="true" />
              <h2 id="quote-basic-heading">기본 정보</h2>
            </div>
            <div className="form-row">
              <div className="form-group half">
                <label htmlFor="quote-name">이름 또는 업체명 <span className="req">*</span></label>
                <input id="quote-name" type="text" autoComplete="name" maxLength={100} required value={customer.name}
                  onChange={e => setCustomer({ ...customer, name: e.target.value })} placeholder="예: 홍길동" />
              </div>
              <div className="form-group half">
                <label htmlFor="quote-phone">연락처 <span className="req">*</span></label>
                <input id="quote-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} required value={customer.phone}
                  onChange={e => setCustomer({ ...customer, phone: e.target.value })} placeholder="010-0000-0000" />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="quote-region">현장 지역 <span className="req">*</span></label>
              <input id="quote-region" type="text" autoComplete="address-level2" maxLength={250} required value={site.address}
                onChange={e => setSite({ ...site, address: e.target.value })} placeholder="예: 서울 강동구 길동" />
              <small className="quote-help">정확한 주소를 몰라도 동네까지만 적으면 돼요.</small>
            </div>
          </section>

          <section id="quote-selection" className="form-section quote-selection" aria-label="견적 자재">
            <div className="quote-optional-body">
              <div className="section-header-row">
                <div className="section-title-wrap">
                  <Layers size={20} className="sec-icon" />
                  <h3>견적 자재{allDisplayItems.length > 0 ? ` · ${allDisplayItems.length}종` : " (선택)"}</h3>
                </div>
                <button type="button" className="btn-add-material-primary" onClick={() => setIsModalOpen(true)}>
                  <Plus size={16} /> 자재 검색 및 추가
                </button>
              </div>

              {quoteItems.some(item => !validQuoteQuantity(item.quantity)) && <p role="alert" className="quote-help">{QUOTE_QUANTITY_ERROR}</p>}
              {materialLoading && <p role="status">선택한 자재를 불러오는 중…</p>}
              {allDisplayItems.length > 0 && <p className="quote-help">자재 수량을 확인해 주세요. 정확한 물량을 모르면 평수나 요청사항을 남겨 주세요.</p>}
              {location.state?.fromProduct && quoteItems.length > 0 &&
                cartItems.some(line => !quoteItems.some(item => String(line.id) === item.id)) &&
                <button type="button" className="quote-import-cart" onClick={() => setQuoteItems(prev => mergeQuoteItems(prev, cartItems))}>장바구니에서 다른 자재 추가</button>}
              {materialError && <p role="alert" className="quote-help">{materialError}</p>}
              {allDisplayItems.length === 0 ? (
                <div className="quote-empty-selection"><p className="quote-help">자재를 아직 고르지 않아도 접수할 수 있어요.</p>
                  {cartItems.length > 0 && !location.state?.fromCart && <button type="button" className="quote-import-cart" onClick={() => setQuoteItems(prev => mergeQuoteItems(prev, cartItems))}>장바구니 자재 가져오기</button>}
                </div>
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
                              onClick={() => handleQtyChange(item.id, stepQuoteQuantity(item.quantity, -1))}
                              aria-label="수량 감소"
                            >
                              <Minus size={14}/>
                            </button>
                            <input 
                              type="number" 
                              step="any" 
                              value={item.quantity ?? ""} 
                              onChange={(e) => handleQtyChange(item.id, e.target.value)}
                              inputMode="decimal"
                              aria-invalid={!validQuoteQuantity(item.quantity)}
                              aria-label="수량 입력"
                            />
                            <button 
                              type="button" 
                              onClick={() => handleQtyChange(item.id, stepQuoteQuantity(item.quantity, 1))}
                              aria-label="수량 증가"
                            >
                              <Plus size={14}/>
                            </button>
                          </div>
                          <span className="qty-unit-txt">{item.unit === 'BOX' ? '박스' : item.unit || '평'}</span>
                        </div>

                        <button 
                          type="button" 
                          className="btn-delete-inquiry-item" 
                          onClick={() => removeQuoteItem(item.id)}
                          aria-label={`${item.name} 견적 목록에서 삭제`}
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
          </section>

          <details className="form-section quote-optional" open={detailsOpen || undefined} onToggle={e => setDetailsOpen(e.currentTarget.open)}>
            <summary>작업 유형·평수·요청사항 (선택)</summary>
            <div className="quote-optional-body">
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
              <textarea id="quote-memo" className="est-textarea" rows={3} maxLength={2000} value={requestMemo}
                onChange={e => setRequestMemo(e.target.value)} placeholder="예: 거실 장판 교체, 자재 추천도 받고 싶어요" />
            </div>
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

          <div className="privacy-consent">
              <label className="checkbox-label">
                <input type="checkbox" checked={agreePrivacy} required
                  onChange={e => setAgreePrivacy(e.target.checked)} />
                개인정보 수집 및 상담 목적 이용에 동의합니다. (필수) <a href="/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a>
              </label>
          </div>
          <div className="est-actions">
            <button type="submit" className="btn-primary btn-submit" disabled={isSubmitting || materialLoading}>
              {isSubmitting ? '접수 중…' : '무료 견적 신청하기'}
            </button>
          </div>
        </form>
      </div>

      {isModalOpen && (
        <MaterialSearchModal 
          onClose={() => setIsModalOpen(false)} 
          defaultQuantity={defaultQuantity}
          items={quoteItems}
          onAdd={addQuoteItem}
        />
      )}

    </MainLayout>
  );
}

