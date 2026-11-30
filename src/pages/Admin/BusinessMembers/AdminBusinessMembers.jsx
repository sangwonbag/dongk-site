// src/pages/Admin/BusinessMembers/AdminBusinessMembers.jsx
import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import MainLayout from '../../../components/layout/MainLayout';
import {
  fetchAdminBusinessMembers,
  fetchAdminBusinessLogs,
  reviewBusinessMember,
  getBusinessLicenseSignedUrl,
} from '../../../services/businessVerificationService';
import { getBusinessStatusMeta } from '../../../utils/businessVerificationUtils';
import {
  ArrowLeft,
  Search,
  RefreshCw,
  Building2,
  CheckCircle2,
  XCircle,
  FileText,
  Clock,
  History,
} from 'lucide-react';
import './AdminBusinessMembers.css';

const STATUS_TABS = [
  { key: 'all', label: '전체' },
  { key: 'pending', label: '인증 대기' },
  { key: 'verified', label: '인증 완료' },
  { key: 'rejected', label: '인증 실패' },
  { key: 'unregistered', label: '미등록' },
];

export default function AdminBusinessMembers() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedMember, setSelectedMember] = useState(null);
  const [memberLogs, setMemberLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadMembers = useCallback(async (overrideStatus = statusFilter, overrideQ = searchQuery) => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchAdminBusinessMembers({ status: overrideStatus, q: overrideQ });
      setMembers(list);
      if (selectedMember) {
        const updated = list.find((m) => m.id === selectedMember.id);
        if (updated) setSelectedMember(updated);
      }
    } catch (err) {
      setError(err.message || '사업자 회원 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, selectedMember?.id]);

  useEffect(() => {
    loadMembers(statusFilter, searchQuery);
  }, [statusFilter]);

  const handleSelectMember = async (member) => {
    setSelectedMember(member);
    setRejectReason(member.business_rejection_reason || '');
    setLoadingLogs(true);
    try {
      const logs = await fetchAdminBusinessLogs(member.id);
      setMemberLogs(logs || []);
    } catch {
      setMemberLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadMembers(statusFilter, searchQuery);
  };

  const handleViewLicense = async (member) => {
    try {
      const data = await getBusinessLicenseSignedUrl(member.id);
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      alert(err.message || '사업자등록증 파일을 열 수 없습니다.');
    }
  };

  const handleReview = async (decision) => {
    if (!selectedMember) return;
    if (decision === 'reject' && !rejectReason.trim()) {
      alert('반려 사유를 입력해 주세요.');
      return;
    }
    const confirmMsg =
      decision === 'approve'
        ? `"${selectedMember.business_name || selectedMember.name}" 회원의 사업자 인증을 승인할까요?`
        : `"${selectedMember.business_name || selectedMember.name}" 회원의 사업자 인증을 반려할까요?`;
    if (!window.confirm(confirmMsg)) return;

    setProcessing(true);
    try {
      const res = await reviewBusinessMember({
        userId: selectedMember.id,
        decision,
        reason: decision === 'reject' ? rejectReason.trim() : '',
      });
      alert(res.message || '처리되었습니다.');
      if (res.profile) {
        setSelectedMember(res.profile);
      }
      await loadMembers(statusFilter, searchQuery);
      const logs = await fetchAdminBusinessLogs(selectedMember.id);
      setMemberLogs(logs || []);
    } catch (err) {
      alert(err.message || '처리 중 오류가 발생했습니다.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <MainLayout>
      <div className="admin-biz-page">
        <div className="admin-biz-header">
          <div className="admin-biz-title-wrap">
            <button type="button" className="admin-biz-back-btn" onClick={() => navigate('/admin')}>
              <ArrowLeft size={16} /> 대시보드
            </button>
            <h1><Building2 size={22} /> 사업자 회원 관리</h1>
          </div>
          <button
            type="button"
            className="admin-biz-refresh-btn"
            onClick={() => loadMembers(statusFilter, searchQuery)}
            disabled={loading}
          >
            <RefreshCw size={15} /> 새로고침
          </button>
        </div>

        {/* 상태 필터 & 검색 바 */}
        <div className="admin-biz-toolbar">
          <div className="admin-biz-tabs">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`admin-biz-tab ${statusFilter === t.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form className="admin-biz-search" onSubmit={handleSearchSubmit}>
            <input
              type="text"
              placeholder="상호, 법인명, 대표자명, 사업자등록번호 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="submit">
              <Search size={15} /> 검색
            </button>
          </form>
        </div>

        {error && <div className="admin-biz-error">{error}</div>}

        <div className="admin-biz-split">
          {/* 왼쪽: 회원 목록 */}
          <div className="admin-biz-list-panel">
            {loading ? (
              <div className="admin-biz-empty">목록을 불러오는 중...</div>
            ) : members.length === 0 ? (
              <div className="admin-biz-empty">조건에 해당하는 회원이 없습니다.</div>
            ) : (
              <table className="admin-biz-table">
                <thead>
                  <tr>
                    <th>상태</th>
                    <th>상호 / 법인명</th>
                    <th>사업자등록번호</th>
                    <th>대표자 / 회원명</th>
                    <th>등록·수정일</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => {
                    const meta = getBusinessStatusMeta(m.business_verification_status);
                    const isSelected = selectedMember?.id === m.id;
                    return (
                      <tr
                        key={m.id}
                        className={isSelected ? 'selected' : ''}
                        onClick={() => handleSelectMember(m)}
                      >
                        <td>
                          <span className={`admin-biz-badge tone-${meta.tone}`}>{meta.label}</span>
                        </td>
                        <td>
                          <strong>{m.business_name || m.company_name || '-'}</strong>
                          <div className="admin-biz-sub">{m.business_type === 'corporate' ? '법인' : m.business_type === 'individual' ? '개인' : '미지정'}</div>
                        </td>
                        <td className="font-mono">{m.business_number || '-'}</td>
                        <td>
                          {m.representative_name || '-'}
                          <div className="admin-biz-sub">{m.name} ({m.username})</div>
                        </td>
                        <td className="admin-biz-sub">
                          {m.business_updated_at
                            ? new Date(m.business_updated_at).toLocaleDateString('ko-KR')
                            : (m.created_at ? new Date(m.created_at).toLocaleDateString('ko-KR') : '-')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* 오른쪽: 상세 심사 패널 */}
          <div className="admin-biz-detail-panel">
            {!selectedMember ? (
              <div className="admin-biz-empty">왼쪽 목록에서 회원을 선택하면 상세 사업자 정보와 승인/반려 도구가 표시됩니다.</div>
            ) : (
              <div className="admin-biz-detail-card">
                <div className="admin-biz-detail-head">
                  <div>
                    <span className={`admin-biz-badge tone-${getBusinessStatusMeta(selectedMember.business_verification_status).tone}`}>
                      {getBusinessStatusMeta(selectedMember.business_verification_status).label}
                    </span>
                    <h2>{selectedMember.business_name || selectedMember.company_name || selectedMember.name}</h2>
                    <p>{selectedMember.name} · {selectedMember.username} · {selectedMember.phone || '연락처 없음'}</p>
                  </div>
                </div>

                <dl className="admin-biz-dl">
                  <div><dt>사업자 구분</dt><dd>{selectedMember.business_type === 'corporate' ? '법인사업자' : selectedMember.business_type === 'individual' ? '개인사업자' : '-'}</dd></div>
                  <div><dt>사업자등록번호</dt><dd className="font-mono">{selectedMember.business_number || '-'}</dd></div>
                  <div><dt>대표자 성명</dt><dd>{selectedMember.representative_name || '-'}</dd></div>
                  <div><dt>개업연월일</dt><dd>{selectedMember.opening_date || '-'}</dd></div>
                  {selectedMember.business_type === 'corporate' && (
                    <div><dt>법인등록번호</dt><dd className="font-mono">{selectedMember.corporate_registration_number || '-'}</dd></div>
                  )}
                  <div><dt>사업장 소재지</dt><dd>{[selectedMember.business_address, selectedMember.business_address_detail].filter(Boolean).join(' ') || '-'}</dd></div>
                  {selectedMember.business_type === 'corporate' && (
                    <div><dt>본점 소재지</dt><dd>{[selectedMember.head_office_address, selectedMember.head_office_address_detail].filter(Boolean).join(' ') || '-'}</dd></div>
                  )}
                  <div><dt>업태</dt><dd>{selectedMember.business_category || '-'}</dd></div>
                  <div><dt>종목</dt><dd>{selectedMember.business_item || '-'}</dd></div>
                  <div><dt>국세청 확인 결과</dt><dd>{selectedMember.business_nts_status || '-'}</dd></div>
                  <div>
                    <dt>사업자등록증</dt>
                    <dd>
                      {selectedMember.business_license_path ? (
                        <button type="button" className="admin-biz-file-btn" onClick={() => handleViewLicense(selectedMember)}>
                          <FileText size={14} /> 파일 열람 (Signed URL)
                        </button>
                      ) : (
                        '미첨부'
                      )}
                    </dd>
                  </div>
                  {selectedMember.business_verified_at && (
                    <div><dt>인증 완료 일시</dt><dd>{new Date(selectedMember.business_verified_at).toLocaleString('ko-KR')}</dd></div>
                  )}
                </dl>

                {/* 관리자 승인 / 반려 컨트롤 */}
                <div className="admin-biz-review-box">
                  <label htmlFor="admin-reject-reason">반려 사유 (반려 시 필수 입력)</label>
                  <textarea
                    id="admin-reject-reason"
                    rows={3}
                    placeholder="예: 사업자등록증 사본의 대표자명과 입력 정보가 불일치합니다."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <div className="admin-biz-review-actions">
                    <button
                      type="button"
                      className="btn-admin-approve"
                      disabled={processing}
                      onClick={() => handleReview('approve')}
                    >
                      <CheckCircle2 size={16} /> 인증 승인
                    </button>
                    <button
                      type="button"
                      className="btn-admin-reject"
                      disabled={processing}
                      onClick={() => handleReview('reject')}
                    >
                      <XCircle size={16} /> 인증 반려
                    </button>
                  </div>
                </div>

                {/* 변경 / 승인 이력 */}
                <div className="admin-biz-logs-box">
                  <h3><History size={15} /> 승인 및 변경 이력</h3>
                  {loadingLogs ? (
                    <div className="admin-biz-sub">이력을 불러오는 중...</div>
                  ) : memberLogs.length === 0 ? (
                    <div className="admin-biz-sub">기록된 이력이 없습니다.</div>
                  ) : (
                    <ul className="admin-biz-log-list">
                      {memberLogs.map((log) => (
                        <li key={log.id}>
                          <div className="log-top">
                            <strong>{log.action}</strong>
                            <span><Clock size={12} /> {new Date(log.created_at).toLocaleString('ko-KR')}</span>
                          </div>
                          <div className="log-mid">
                            {log.previous_status || '-'} → <strong>{log.new_status}</strong> ({log.actor_name || log.actor_role})
                          </div>
                          {log.reason && <div className="log-reason">{log.reason}</div>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
