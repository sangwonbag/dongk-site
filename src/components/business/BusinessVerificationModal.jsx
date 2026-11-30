// src/components/business/BusinessVerificationModal.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, ShieldCheck, Clock, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useEstimateCart } from '../../contexts/EstimateCartContext';
import BusinessVerificationForm from './BusinessVerificationForm';
import {
  getBusinessStatusMeta,
  getPendingPurchaseFlow,
  clearPendingPurchaseFlow,
  saveSelectedCartIds,
} from '../../utils/businessVerificationUtils';
import { fetchMyBusinessProfile } from '../../services/businessVerificationService';
import './BusinessVerificationModal.css';

export default function BusinessVerificationModal() {
  const navigate = useNavigate();
  const {
    user,
    isBusinessModalOpen,
    closeBusinessModal,
    updateUserBusinessProfile,
  } = useAuth();
  const { setPendingDirectOrder } = useEstimateCart();

  const [freshProfile, setFreshProfile] = useState(null);
  const [pendingNotice, setPendingNotice] = useState('');

  useEffect(() => {
    if (!isBusinessModalOpen || !user) return;
    let active = true;
    fetchMyBusinessProfile()
      .then((profile) => {
        if (active && profile) {
          setPendingNotice('');
          setFreshProfile(profile);
          updateUserBusinessProfile(profile);
        }
      })
      .catch(() => {
        if (active) {
          setPendingNotice('');
          setFreshProfile(user);
        }
      });
    return () => {
      active = false;
    };
  }, [isBusinessModalOpen, user?.id]);

  if (!isBusinessModalOpen || !user) return null;

  const activeProfile = freshProfile || user;
  const statusMeta = getBusinessStatusMeta(activeProfile?.business_verification_status);

  const handleSuccess = (result) => {
    if (result?.profile) {
      setFreshProfile(result.profile);
      updateUserBusinessProfile(result.profile);
    }

    if (result?.status === 'verified') {
      const flow = getPendingPurchaseFlow();
      clearPendingPurchaseFlow();
      closeBusinessModal();

      if (flow?.mode === 'buyNow' && flow.item) {
        setPendingDirectOrder(flow.item);
        navigate(flow.returnTo || '/checkout', {
          state: {
            purchaseMode: 'buyNow',
            isDirect: true,
            directOrderItem: flow.item,
            buyNowItem: flow.item,
          },
        });
        return;
      }

      if (flow?.mode === 'cartSelected' && Array.isArray(flow.selectedIds)) {
        saveSelectedCartIds(flow.selectedIds);
        navigate(flow.returnTo || '/checkout', {
          state: {
            purchaseMode: 'cart',
            selectedCartIds: flow.selectedIds,
          },
        });
        return;
      }

      if (flow?.returnTo) {
        navigate(flow.returnTo);
      }
      return;
    }

    // 국세청 API 미설정 등으로 'pending' 상태가 된 경우
    setPendingNotice(
      result?.message ||
        '사업자 정보가 접수되어 관리자 확인 대기 상태입니다. 승인 완료 후 기존 선택 상품으로 주문하실 수 있습니다.'
    );
  };

  return (
    <div className="biz-modal-overlay" onClick={closeBusinessModal}>
      <div className="biz-modal-container" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="biz-modal-title">
        <div className="biz-modal-header">
          <div>
            <div className="biz-modal-badge-row">
              <span className={`biz-status-pill tone-${statusMeta.tone}`}>
                사업자 상태: {statusMeta.label}
              </span>
            </div>
            <h2 id="biz-modal-title" className="biz-modal-title">
              <ShieldCheck size={20} /> 사업자등록증 인증
            </h2>
            <p className="biz-modal-subtitle">
              도매·사업자 전용 주문 결제를 위해 최초 1회 사업자 인증이 필요합니다. 인증 완료 후 선택하신 상품 주문 화면으로 자동 복귀합니다.
            </p>
          </div>
          <button
            type="button"
            className="biz-modal-close-btn"
            onClick={closeBusinessModal}
            aria-label="사업자 인증 창 닫기"
          >
            <X size={20} />
          </button>
        </div>

        <div className="biz-modal-body">
          {activeProfile?.business_verification_status === 'rejected' && activeProfile?.business_rejection_reason && (
            <div className="biz-modal-status-banner danger">
              <AlertTriangle size={16} />
              <div>
                <strong>이전 인증 실패 사유:</strong> {activeProfile.business_rejection_reason}
              </div>
            </div>
          )}

          {(activeProfile?.business_verification_status === 'pending' || pendingNotice) && (
            <div className="biz-modal-status-banner warning">
              <Clock size={16} />
              <div>
                <strong>관리자 확인 대기 중</strong>
                <p>
                  {pendingNotice ||
                    '접수된 사업자 정보를 관리자가 확인 중입니다. 정보 수정이 필요하면 아래에서 다시 제출할 수 있으며, 승인 완료 시 마이페이지에서 확인 후 바로 주문하실 수 있습니다.'}
                </p>
                <button
                  type="button"
                  className="biz-modal-mypage-link"
                  onClick={() => {
                    closeBusinessModal();
                    navigate('/mypage?tab=business');
                  }}
                >
                  마이페이지 사업자 정보 관리로 이동
                </button>
              </div>
            </div>
          )}

          <BusinessVerificationForm
            initialProfile={activeProfile}
            onSuccess={handleSuccess}
            onCancel={closeBusinessModal}
            submitLabel="사업자 인증 후 구매 계속하기"
          />
        </div>
      </div>
    </div>
  );
}
