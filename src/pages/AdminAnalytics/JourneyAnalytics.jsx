import React, { useEffect, useState } from 'react';
import { useInquiryAccess } from '../../contexts/InquiryAccessContext';

const sources = {
  google:'구글', naver:'네이버', daum:'다음', bing:'빙', chatgpt:'ChatGPT',
  instagram:'인스타그램', facebook:'페이스북', threads:'스레드', kakao:'카카오', youtube:'유튜브',
  paid_google:'구글 광고', paid_naver:'네이버 광고', paid_other:'기타 광고',
  other_referral:'기타 외부 링크', direct_unknown:'직접 방문 / 출처 확인 불가'
};
const paths = {'/':'홈','/materials':'자재 목록','/materials/detail':'상품 상세','/samplebooks':'샘플북','/cases':'시공 사례','/guide':'가이드','/guide/detail':'가이드 상세','/estimate/request':'견적 문의','/cart':'장바구니','/checkout':'주문서'};
const number = n => Number(n || 0).toLocaleString('ko-KR');
const rate = (n,d) => d ? (100*n/d).toFixed(1)+'%' : '—';

export default function JourneyAnalytics({ refreshToken }) {
  const { client, checking } = useInquiryAccess();
  const [result,setResult] = useState(null);
  const current = result?.client === client && result?.refreshToken === refreshToken ? result : null;
  const data = current?.data;
  const error = current?.error;
  useEffect(() => {
    let active = true;
    if (client) client.rpc('dk_journey_summary').then(({data,error}) => {
      if (active) setResult({client,refreshToken,data,error: Boolean(error || !data)});
    }).catch(() => { if (active) setResult({client,refreshToken,error:true}); });
    return () => { active=false; };
  },[client,refreshToken]);
  if (checking) return <p role="status">관리자 권한 확인 중…</p>;
  if (!client) return <p role="status" className="analytics-error-banner">유입·전환 통계는 인증된 관리자 세션에서만 볼 수 있습니다. 관리자 보안 인증을 먼저 완료해 주세요.</p>;
  if (error) return <p role="status" className="analytics-error-banner">전환 통계를 불러오지 못했습니다. 새로고침해 주세요.</p>;
  if (!data) return <p role="status">유입·전환 통계 불러오는 중…</p>;
  const cards = [
    ['유입 탭',data.visits],['상품 상세를 본 탭',data.detail],['장바구니 이용 탭',data.cart],
    ['주문서 방문 탭',data.checkout],['접수된 견적 문의',data.inquiries],['연결된 유효 주문',data.orders],
    ['연결된 입금완료 주문',data.paid],['연결된 입금완료 주문금액',number(data.paidAmount)+'원'],
    ['주문 전환율',rate(data.convertingVisits,data.visits)]
  ];
  return <section aria-label="고객 유입부터 주문까지" style={{marginBottom:32}}>
    <h2>고객 유입부터 실제 주문까지</h2>
    <p className="card-subtitle">최근 30일(한국시간) · 방문 통계 동의 탭만 추적 · 주문과 상품 상세가 실제 DB에 저장된 경우 집계 · 서로 다른 경로로 진행할 수 있어 단계별 숫자는 순차 이탈률이 아닙니다.</p>
    <div className="analytics-summary-grid">
      {cards.map(([label,value]) => <div className="analytics-summary-card" key={label}><div className="card-info">
        <span className="card-label">{label}</span><strong className="card-value">{typeof value==='number'?number(value):value}</strong>
      </div></div>)}
    </div>
    <p>전체 유효 주문 <strong>{number(data.allOrders)}건</strong> 중 유입 연결 {number(data.orders)}건 / 연결 없음 {number(data.allOrders-data.orders)}건 · 전체 입금완료 {number(data.allPaid)}건 ({number(data.allPaidAmount)}원).</p>
    <p className="card-subtitle">동의 거부, 다른 브라우저·탭, 수집 전 주문 등은 연결되지 않을 수 있습니다. 취소 주문 및 상품 없는 주문은 제외하고 입금 상태가 'paid'인 주문만 입금완료로 집계합니다.</p>
    <h3>유입 채널별 실제 성과</h3>
    <div style={{overflowX:'auto'}}><table className="analytics-table" style={{width:'100%',minWidth:830,textAlign:'right'}}>
      <thead><tr>{['채널','유입 탭','상품','장바구니','주문서','문의','주문','전환율','입금완료','주문금액'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{data.sources.map(s=><tr key={s.source}><th style={{textAlign:'left'}}>{sources[s.source]||'기타'}</th>
        {[s.visits,s.detail,s.cart,s.checkout,s.inquiries,s.orders].map((v,i)=><td key={i}>{number(v)}</td>)}
        <td>{rate(s.converting_visits,s.visits)}</td><td>{number(s.paid)}</td><td>{number(s.paid_amount)}원</td></tr>)}</tbody>
    </table>{!data.sources.length&&<p>아직 동의한 유입 기록이 없습니다.</p>}</div>
    <h3>첫 방문 페이지</h3>
    <ul>{data.entries.map(e=><li key={e.entry_path}>{paths[e.entry_path]||e.entry_path}: {number(e.visits)}탭</li>)}</ul>
    <h3>관심 상품 상위 15개</h3>
    <div style={{overflowX:'auto'}}><table className="analytics-table" style={{width:'100%',textAlign:'left'}}>
      <thead><tr><th>브랜드</th><th>상품</th><th>조회 탭</th><th>담은 탭</th></tr></thead>
      <tbody>{data.products.map((p,i)=><tr key={i}><td>{p.brand}</td><td>{p.name} ({p.code})</td><td>{number(p.views)}</td><td>{number(p.carts)}</td></tr>)}</tbody>
    </table>{!data.products.length&&<p>아직 상품별 조회 기록이 없습니다.</p>}</div>
    <p className="card-subtitle">원본 검색어와 개인정보는 수집하지 않습니다. 검색 플랫폼의 실제 검색어는 별도 집계가 필요하며 개별 주문에 임의로 연결하지 않습니다.</p>
  </section>;
}
