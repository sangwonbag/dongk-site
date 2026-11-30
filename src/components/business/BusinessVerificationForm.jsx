// src/components/business/BusinessVerificationForm.jsx
import React, { useState, useEffect, useRef } from 'react';
import { Building2, UserCheck, Search, Plus, X, Upload, FileText, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import {
  formatBusinessNumber,
  formatCorporateNumber,
  formatOpeningDate,
  validateBusinessNumberChecksum,
  isValidDateYmd,
  parseMultiValueList,
  extractDigits,
} from '../../utils/businessVerificationUtils';
import {
  uploadBusinessLicenseFile,
  submitBusinessVerification,
  getBusinessLicenseSignedUrl,
} from '../../services/businessVerificationService';
import './BusinessVerificationForm.css';

function loadDaumPostcodeScript() {
  return new Promise((resolve, reject) => {
    if (window.daum?.Postcode || window.kakao?.Postcode) {
      resolve(window.daum?.Postcode || window.kakao?.Postcode);
      return;
    }
    const existing = document.getElementById('daum-postcode-script-biz');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.daum?.Postcode || window.kakao?.Postcode));
      existing.addEventListener('error', () => reject(new Error('주소 검색 스크립트 로드 실패')));
      return;
    }
    const script = document.createElement('script');
    script.id = 'daum-postcode-script-biz';
    script.src = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
    script.async = true;
    script.onload = () => resolve(window.daum?.Postcode || window.kakao?.Postcode);
    script.onerror = () => reject(new Error('주소 검색 스크립트 로드 실패'));
    document.head.appendChild(script);
  });
}

export default function BusinessVerificationForm({
  initialProfile = null,
  onSuccess,
  onCancel,
  submitLabel = '사업자 인증 및 저장',
  showCoreChangeWarning = false,
}) {
  const [businessType, setBusinessType] = useState(
    initialProfile?.business_type === 'corporate' ? 'corporate' : 'individual'
  );
  const [businessNumber, setBusinessNumber] = useState(
    initialProfile?.business_number ? formatBusinessNumber(initialProfile.business_number) : ''
  );
  const [businessName, setBusinessName] = useState(initialProfile?.business_name || '');
  const [representativeName, setRepresentativeName] = useState(initialProfile?.representative_name || '');
  const [openingDate, setOpeningDate] = useState(initialProfile?.opening_date || '');
  const [corporateNumber, setCorporateNumber] = useState(
    initialProfile?.corporate_registration_number
      ? formatCorporateNumber(initialProfile.corporate_registration_number)
      : ''
  );
  const [businessAddress, setBusinessAddress] = useState(initialProfile?.business_address || '');
  const [businessAddressDetail, setBusinessAddressDetail] = useState(initialProfile?.business_address_detail || '');
  const [headOfficeAddress, setHeadOfficeAddress] = useState(initialProfile?.head_office_address || '');
  const [headOfficeAddressDetail, setHeadOfficeAddressDetail] = useState(initialProfile?.head_office_address_detail || '');
  const [sameAsBusinessAddress, setSameAsBusinessAddress] = useState(false);

  const [categories, setCategories] = useState(() => parseMultiValueList(initialProfile?.business_category));
  const [categoryInput, setCategoryInput] = useState('');
  const [items, setItems] = useState(() => parseMultiValueList(initialProfile?.business_item));
  const [itemInput, setItemInput] = useState('');

  const [selectedFile, setSelectedFile] = useState(null);
  const [existingLicensePath, setExistingLicensePath] = useState(initialProfile?.business_license_path || '');
  const [existingLicenseName, setExistingLicenseName] = useState(initialProfile?.business_license_filename || '');
  const [privacyAgreed, setPrivacyAgreed] = useState(Boolean(initialProfile?.business_privacy_agreed_at));

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [postcodeTarget, setPostcodeTarget] = useState(null); // 'business' | 'head' | null
  const postcodeLayerRef = useRef(null);

  useEffect(() => {
    if (!initialProfile) return;
    if (initialProfile.business_type) {
      setBusinessType(initialProfile.business_type === 'corporate' ? 'corporate' : 'individual');
    }
    if (initialProfile.business_number) setBusinessNumber(formatBusinessNumber(initialProfile.business_number));
    if (initialProfile.business_name) setBusinessName(initialProfile.business_name);
    if (initialProfile.representative_name) setRepresentativeName(initialProfile.representative_name);
    if (initialProfile.opening_date) setOpeningDate(initialProfile.opening_date);
    if (initialProfile.corporate_registration_number) {
      setCorporateNumber(formatCorporateNumber(initialProfile.corporate_registration_number));
    }
    if (initialProfile.business_address) setBusinessAddress(initialProfile.business_address);
    if (initialProfile.business_address_detail) setBusinessAddressDetail(initialProfile.business_address_detail);
    if (initialProfile.head_office_address) setHeadOfficeAddress(initialProfile.head_office_address);
    if (initialProfile.head_office_address_detail) setHeadOfficeAddressDetail(initialProfile.head_office_address_detail);
    if (initialProfile.business_category) setCategories(parseMultiValueList(initialProfile.business_category));
    if (initialProfile.business_item) setItems(parseMultiValueList(initialProfile.business_item));
    if (initialProfile.business_license_path) setExistingLicensePath(initialProfile.business_license_path);
    if (initialProfile.business_license_filename) setExistingLicenseName(initialProfile.business_license_filename);
    if (initialProfile.business_privacy_agreed_at) setPrivacyAgreed(true);
  }, [initialProfile]);

  // 사업장 소재지와 본점 소재지 동일 체크 시 자동 복사
  useEffect(() => {
    if (sameAsBusinessAddress && businessType === 'corporate') {
      setHeadOfficeAddress(businessAddress);
      setHeadOfficeAddressDetail(businessAddressDetail);
    }
  }, [sameAsBusinessAddress, businessAddress, businessAddressDetail, businessType]);

  // 주소 검색 임베드 레이어
  useEffect(() => {
    if (!postcodeTarget || !postcodeLayerRef.current) return;
    let active = true;
    loadDaumPostcodeScript()
      .then((Postcode) => {
        if (!active || !Postcode || !postcodeLayerRef.current) return;
        postcodeLayerRef.current.innerHTML = '';
        new Postcode({
          oncomplete: (data) => {
            const addr = data.roadAddress || data.jibunAddress || '';
            if (postcodeTarget === 'business') {
              setBusinessAddress(addr);
            } else if (postcodeTarget === 'head') {
              setHeadOfficeAddress(addr);
              setSameAsBusinessAddress(false);
            }
            setPostcodeTarget(null);
          },
          width: '100%',
          height: '100%',
        }).embed(postcodeLayerRef.current);
      })
      .catch(() => {
        if (active) {
          setErrorMsg('주소 검색 창을 불러오지 못했습니다. 주소를 직접 입력해 주세요.');
          setPostcodeTarget(null);
        }
      });
    return () => {
      active = false;
    };
  }, [postcodeTarget]);

  const addTag = (rawVal, list, setter, inputSetter) => {
    const tokens = String(rawVal || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    const next = [...list];
    tokens.forEach((t) => {
      if (!next.includes(t)) next.push(t);
    });
    setter(next);
    inputSetter('');
  };

  const removeTag = (val, list, setter) => {
    setter(list.filter((item) => item !== val));
  };

  const bizDigits = extractDigits(businessNumber);
  const bizChecksumValid = bizDigits.length === 10 && validateBusinessNumberChecksum(bizDigits);

  const handleOpenExistingLicense = async () => {
    try {
      const data = await getBusinessLicenseSignedUrl(initialProfile?.id);
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErrorMsg(err.message || '사업자등록증 파일을 열 수 없습니다.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusNotice('');

    // 입력 칸에 남아있는 업태/종목도 자동 반영
    const finalCategories = [...categories];
    if (categoryInput.trim()) {
      categoryInput.split(',').map((v) => v.trim()).filter(Boolean).forEach((v) => {
        if (!finalCategories.includes(v)) finalCategories.push(v);
      });
    }
    const finalItems = [...items];
    if (itemInput.trim()) {
      itemInput.split(',').map((v) => v.trim()).filter(Boolean).forEach((v) => {
        if (!finalItems.includes(v)) finalItems.push(v);
      });
    }

    // 1 & 2. 사업자등록번호 10자리 및 체크섬 검증
    if (bizDigits.length !== 10 || !validateBusinessNumberChecksum(bizDigits)) {
      setErrorMsg('잘못된 사업자등록번호입니다.');
      return;
    }

    // 3. 필수 항목 검증
    if (!businessName.trim()) {
      setErrorMsg(businessType === 'corporate' ? '법인명(단체명)을 입력해 주세요.' : '상호를 입력해 주세요.');
      return;
    }
    if (!representativeName.trim()) {
      setErrorMsg('대표자 성명을 입력해 주세요.');
      return;
    }
    if (!isValidDateYmd(openingDate)) {
      setErrorMsg('개업연월일을 YYYY-MM-DD 형식으로 정확히 입력해 주세요.');
      return;
    }
    if (businessType === 'corporate') {
      const corpDigits = extractDigits(corporateNumber);
      if (corpDigits.length !== 13) {
        setErrorMsg('법인사업자는 법인등록번호 13자리를 정확히 입력해 주세요.');
        return;
      }
      if (!headOfficeAddress.trim()) {
        setErrorMsg('법인사업자는 본점 소재지를 입력해 주세요.');
        return;
      }
    }
    if (!businessAddress.trim()) {
      setErrorMsg('사업장 소재지를 입력해 주세요.');
      return;
    }
    if (finalCategories.length === 0) {
      setErrorMsg('업태를 1개 이상 입력해 주세요.');
      return;
    }
    if (finalItems.length === 0) {
      setErrorMsg('종목을 1개 이상 입력해 주세요.');
      return;
    }
    if (!privacyAgreed) {
      setErrorMsg('개인정보 수집 및 이용 동의는 필수입니다.');
      return;
    }

    setSubmitting(true);
    try {
      let uploadedPath = existingLicensePath || null;
      let uploadedName = existingLicenseName || null;

      if (selectedFile) {
        const uploaded = await uploadBusinessLicenseFile(selectedFile);
        if (uploaded) {
          uploadedPath = uploaded.path;
          uploadedName = uploaded.fileName;
          setExistingLicensePath(uploaded.path);
          setExistingLicenseName(uploaded.fileName);
        }
      }

      const result = await submitBusinessVerification({
        business_type: businessType,
        business_number: businessNumber,
        business_name: businessName.trim(),
        representative_name: representativeName.trim(),
        opening_date: openingDate.trim(),
        corporate_registration_number: businessType === 'corporate' ? corporateNumber : null,
        business_address: businessAddress.trim(),
        business_address_detail: businessAddressDetail.trim(),
        head_office_address: businessType === 'corporate' ? headOfficeAddress.trim() : null,
        head_office_address_detail: businessType === 'corporate' ? headOfficeAddressDetail.trim() : null,
        business_category: finalCategories,
        business_item: finalItems,
        business_license_path: uploadedPath,
        business_license_filename: uploadedName,
        privacy_agreed: true,
      });

      setCategories(finalCategories);
      setItems(finalItems);
      setCategoryInput('');
      setItemInput('');
      setSelectedFile(null);
      setStatusNotice(result.message || '사업자 인증 정보가 저장되었습니다.');

      if (onSuccess) {
        onSuccess(result);
      }
    } catch (err) {
      setErrorMsg(err.message || '인증 서버 연결에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="biz-verify-form" onSubmit={handleSubmit} noValidate>
      {showCoreChangeWarning && (
        <div className="biz-warning-banner">
          <AlertCircle size={16} />
          <span>
            사업자등록번호, 대표자 성명, 개업연월일을 변경하면 기존 인증이 해제되며 재인증이 진행됩니다.
          </span>
        </div>
      )}

      {/* 1. 사업자 구분 */}
      <div className="biz-field-group">
        <label className="biz-label">
          사업자 구분 <span className="biz-req">*</span>
        </label>
        <div className="biz-type-toggle">
          <button
            type="button"
            className={`biz-type-btn ${businessType === 'individual' ? 'active' : ''}`}
            onClick={() => setBusinessType('individual')}
          >
            <UserCheck size={16} /> 개인사업자
          </button>
          <button
            type="button"
            className={`biz-type-btn ${businessType === 'corporate' ? 'active' : ''}`}
            onClick={() => setBusinessType('corporate')}
          >
            <Building2 size={16} /> 법인사업자
          </button>
        </div>
      </div>

      {/* 2. 사업자등록번호 & 개업연월일 */}
      <div className="biz-grid-2">
        <div className="biz-field-group">
          <label className="biz-label" htmlFor="biz-number-input">
            사업자등록번호 <span className="biz-req">*</span>
          </label>
          <input
            id="biz-number-input"
            type="text"
            inputMode="numeric"
            className="biz-input"
            placeholder="000-00-00000"
            value={businessNumber}
            onChange={(e) => setBusinessNumber(formatBusinessNumber(e.target.value))}
            maxLength={12}
            autoComplete="off"
          />
          {bizDigits.length > 0 && (
            <div className={`biz-hint ${bizChecksumValid ? 'valid' : 'invalid'}`}>
              {bizDigits.length < 10
                ? '숫자 10자리를 입력해 주세요.'
                : bizChecksumValid
                  ? '사업자등록번호 형식 확인됨'
                  : '잘못된 사업자등록번호입니다.'}
            </div>
          )}
        </div>

        <div className="biz-field-group">
          <label className="biz-label" htmlFor="biz-opening-date">
            개업연월일 <span className="biz-req">*</span>
          </label>
          <div className="biz-date-combo">
            <input
              id="biz-opening-date"
              type="text"
              inputMode="numeric"
              className="biz-input"
              placeholder="YYYY-MM-DD"
              value={openingDate}
              onChange={(e) => setOpeningDate(formatOpeningDate(e.target.value))}
              maxLength={10}
            />
            <input
              type="date"
              aria-label="개업연월일 달력 선택"
              className="biz-date-picker"
              value={isValidDateYmd(openingDate) ? openingDate : ''}
              onChange={(e) => setOpeningDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* 3. 상호/법인명 & 대표자 성명 */}
      <div className="biz-grid-2">
        <div className="biz-field-group">
          <label className="biz-label" htmlFor="biz-name-input">
            {businessType === 'corporate' ? '법인명(단체명)' : '상호'} <span className="biz-req">*</span>
          </label>
          <input
            id="biz-name-input"
            type="text"
            className="biz-input"
            placeholder={businessType === 'corporate' ? '예: 주식회사 ○○○' : '사업자등록증상 상호 입력'}
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            autoComplete="organization"
          />
        </div>

        <div className="biz-field-group">
          <label className="biz-label" htmlFor="biz-rep-input">
            대표자 성명 <span className="biz-req">*</span>
          </label>
          <input
            id="biz-rep-input"
            type="text"
            className="biz-input"
            placeholder="사업자등록증상 대표자 성명"
            value={representativeName}
            onChange={(e) => setRepresentativeName(e.target.value)}
            autoComplete="name"
          />
        </div>
      </div>

      {/* 4. 법인등록번호 (법인사업자만) */}
      {businessType === 'corporate' && (
        <div className="biz-field-group">
          <label className="biz-label" htmlFor="biz-corp-number">
            법인등록번호 <span className="biz-req">*</span>
          </label>
          <input
            id="biz-corp-number"
            type="text"
            inputMode="numeric"
            className="biz-input"
            placeholder="000000-0000000"
            value={corporateNumber}
            onChange={(e) => setCorporateNumber(formatCorporateNumber(e.target.value))}
            maxLength={14}
            autoComplete="off"
          />
        </div>
      )}

      {/* 5. 사업장 소재지 */}
      <div className="biz-field-group">
        <label className="biz-label" htmlFor="biz-address-input">
          사업장 소재지 <span className="biz-req">*</span>
        </label>
        <div className="biz-address-row">
          <input
            id="biz-address-input"
            type="text"
            className="biz-input"
            placeholder="주소 검색 버튼으로 기본 주소를 입력해 주세요"
            value={businessAddress}
            onChange={(e) => setBusinessAddress(e.target.value)}
          />
          <button
            type="button"
            className="biz-addr-search-btn"
            onClick={() => setPostcodeTarget('business')}
          >
            <Search size={15} /> 주소 검색
          </button>
        </div>
        <input
          type="text"
          className="biz-input biz-mt-6"
          placeholder="상세 주소 (동, 호수, 층 등)"
          value={businessAddressDetail}
          onChange={(e) => setBusinessAddressDetail(e.target.value)}
        />
      </div>

      {/* 6. 본점 소재지 (법인사업자만) */}
      {businessType === 'corporate' && (
        <div className="biz-field-group">
          <div className="biz-label-row">
            <label className="biz-label" htmlFor="biz-head-address-input">
              본점 소재지 <span className="biz-req">*</span>
            </label>
            <label className="biz-inline-check">
              <input
                type="checkbox"
                checked={sameAsBusinessAddress}
                onChange={(e) => setSameAsBusinessAddress(e.target.checked)}
              />
              <span>사업장 소재지와 동일</span>
            </label>
          </div>
          <div className="biz-address-row">
            <input
              id="biz-head-address-input"
              type="text"
              className="biz-input"
              placeholder="본점 기본 주소"
              value={headOfficeAddress}
              onChange={(e) => {
                setHeadOfficeAddress(e.target.value);
                setSameAsBusinessAddress(false);
              }}
            />
            <button
              type="button"
              className="biz-addr-search-btn"
              onClick={() => setPostcodeTarget('head')}
            >
              <Search size={15} /> 주소 검색
            </button>
          </div>
          <input
            type="text"
            className="biz-input biz-mt-6"
            placeholder="본점 상세 주소"
            value={headOfficeAddressDetail}
            onChange={(e) => {
              setHeadOfficeAddressDetail(e.target.value);
              setSameAsBusinessAddress(false);
            }}
          />
        </div>
      )}

      {/* 주소 검색 임베드 모달 */}
      {postcodeTarget && (
        <div className="biz-postcode-overlay" onClick={() => setPostcodeTarget(null)}>
          <div className="biz-postcode-box" onClick={(e) => e.stopPropagation()}>
            <div className="biz-postcode-header">
              <strong>주소 검색</strong>
              <button type="button" onClick={() => setPostcodeTarget(null)} aria-label="주소 검색 닫기">
                <X size={18} />
              </button>
            </div>
            <div ref={postcodeLayerRef} className="biz-postcode-embed" />
          </div>
        </div>
      )}

      {/* 7. 업태 & 종목 (복수 입력 가능) */}
      <div className="biz-grid-2">
        <div className="biz-field-group">
          <label className="biz-label" htmlFor="biz-category-input">
            업태 (복수 입력 가능) <span className="biz-req">*</span>
          </label>
          <div className="biz-tag-input-row">
            <input
              id="biz-category-input"
              type="text"
              className="biz-input"
              placeholder="예: 도매 및 소매업, 건설업"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag(categoryInput, categories, setCategories, setCategoryInput);
                }
              }}
            />
            <button
              type="button"
              className="biz-tag-add-btn"
              onClick={() => addTag(categoryInput, categories, setCategories, setCategoryInput)}
            >
              <Plus size={15} /> 추가
            </button>
          </div>
          {categories.length > 0 && (
            <div className="biz-tag-list">
              {categories.map((cat) => (
                <span key={cat} className="biz-tag-chip">
                  {cat}
                  <button type="button" onClick={() => removeTag(cat, categories, setCategories)} aria-label={`${cat} 삭제`}>
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="biz-field-group">
          <label className="biz-label" htmlFor="biz-item-input">
            종목 (복수 입력 가능) <span className="biz-req">*</span>
          </label>
          <div className="biz-tag-input-row">
            <input
              id="biz-item-input"
              type="text"
              className="biz-input"
              placeholder="예: 건축자재, 실내건축공사업"
              value={itemInput}
              onChange={(e) => setItemInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag(itemInput, items, setItems, setItemInput);
                }
              }}
            />
            <button
              type="button"
              className="biz-tag-add-btn"
              onClick={() => addTag(itemInput, items, setItems, setItemInput)}
            >
              <Plus size={15} /> 추가
            </button>
          </div>
          {items.length > 0 && (
            <div className="biz-tag-list">
              {items.map((it) => (
                <span key={it} className="biz-tag-chip">
                  {it}
                  <button type="button" onClick={() => removeTag(it, items, setItems)} aria-label={`${it} 삭제`}>
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 8. 사업자등록증 파일 첨부 (선택) */}
      <div className="biz-field-group">
        <label className="biz-label">사업자등록증 사본 첨부 (선택 · JPG, PNG, PDF / 최대 10MB)</label>
        <div className="biz-file-box">
          <label className="biz-file-upload-btn">
            <Upload size={15} />
            <span>{selectedFile ? '파일 변경' : '파일 선택'}</span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setSelectedFile(f);
              }}
            />
          </label>
          <div className="biz-file-meta">
            {selectedFile ? (
              <span className="biz-file-selected">
                <FileText size={14} /> {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)}MB)
              </span>
            ) : existingLicensePath ? (
              <button type="button" className="biz-file-link" onClick={handleOpenExistingLicense}>
                <FileText size={14} /> 등록된 파일 보기 ({existingLicenseName || '사업자등록증'})
              </button>
            ) : (
              <span className="biz-file-placeholder">비공개 보안 스토리지에 안전하게 암호화 저장됩니다.</span>
            )}
          </div>
        </div>
      </div>

      {/* 9. 개인정보 수집 및 이용 동의 */}
      <div className="biz-privacy-box">
        <label className="biz-privacy-check">
          <input
            type="checkbox"
            checked={privacyAgreed}
            onChange={(e) => setPrivacyAgreed(e.target.checked)}
          />
          <span>
            <strong>[필수]</strong> 사업자 진위확인, 세금계산서 발행 및 주문 처리를 위한 사업자 정보·개인정보 수집 및 이용에 동의합니다.
          </span>
        </label>
      </div>

      {errorMsg && (
        <div className="biz-alert-box error" role="alert">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusNotice && (
        <div className="biz-alert-box success" role="status">
          <CheckCircle2 size={16} />
          <span>{statusNotice}</span>
        </div>
      )}

      <div className="biz-form-actions">
        {onCancel && (
          <button type="button" className="biz-btn-cancel" onClick={onCancel} disabled={submitting}>
            취소
          </button>
        )}
        <button type="submit" className="biz-btn-submit" disabled={submitting}>
          <ShieldCheck size={17} />
          {submitting ? '국세청 진위확인 중...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
