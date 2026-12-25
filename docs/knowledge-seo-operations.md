# 자재 정보센터 운영

- /knowledge: 브랜드별 공개 제품, 수량 계산기 4종, 품번·대체 후보, 공개 시공사례.
- 모든 브랜드별 상세 상품 링크는 동일한 공개 SEO 상품 스냅샷에서 생성된다. 가격 및 회원 전용 정보는 내보내지 않는다.
- 시공사례는 공개/활성 조건을 만족하는 실제 DB 사례만 사용한다. 저장된 제품 FK 또는 연결 slug가 공개 상품의 canonical/alias와 유일하게 일치하는 경우에만 상호 연결한다. 미연결 사례는 확인 필요로 표시한다.
- 단종 여부는 제조사 공지 또는 회사가 확인한 기록이 없으면 추정하지 않는다. 공개 목록 미등록은 단종의 증거가 아니고, 비슷한 자재는 공식 대체품과 구분한다.
- 자재 및 운임 계산 결과는 현장 실측과 운송사 견적을 대체하지 않는다. 운임은 실제 견적을 입력한다.
- 개발 검증: npm run test:seo
- Vercel 프로덕션 환경 INDEXNOW_KEY를 안전하게 등록하면 배포 시 루트에 키 검증 파일이 생성된다. 미리보기는 생성하지 않는다. 실제 도메인과 사이트맵이 새 배포를 가리키는 것을 확인한 후, 신뢰된 환경에서 INDEXNOW_KEY를 주입하여 node scripts/submitKnowledgeIndexNow.mjs --submit 실행. 새 정보센터 URL만 제출하며 200/202는 수신 상태이지 색인 완료가 아니다. 반복 제출 금지. 변경된 URL만 추가 제출.
- 네이버 서치어드바이저와 Bing Webmaster Tools에 https://dkfloor.co.kr/sitemap.xml 등록/수집 확인. Google Search Console에서 새 URL의 색인 현황 확인. 계정 소유권 검증 필요.
- 제조사·협력업체 링크는 실제 관계 및 게시 동의 확인 후 확보. 허위 리뷰, 링크 구매, 대량 무관 링크 사용 금지.
- 지표: 28일 클릭·노출·CTR, 브랜드·품번 검색, 정보센터 랜딩 후 견적 전환. 검색엔진의 실제 색인은 배포와 별개로 측정한다.

### 자동 갱신 및 검색 수집 검증 (2026-12-25)
- 운영 `/seo-catalog-status.json`은 빌드 소스·공개 상품/사례 수 및 지문만 반환합니다. `scripts/seoCatalogFingerprint.sql`의 익명 공개 집계와 정확히 비교하며, 불일치할 때 같은 main SHA의 운영 READY 배포가 확인되고 중복 배포가 없는 경우에 한해 재배포합니다. 상품 사이트맵 URL 수는 publicProductCount와, 방문 가능한 공개 사례 수는 publishedCaseCount와 별도로 대조합니다.
- IndexNow는 먼저 변경된 canonical URL의 명시 JSON 배열을 준비하고 `node scripts/submitKnowledgeIndexNow.mjs --urls-file changed-urls.json`으로 실제 사이트맵 멤버십을 검증합니다. 승인된 실행 환경에서 프로덕션 INDEXNOW_KEY가 주입된 경우에만 `--submit`을 사용합니다. 무분별한 전체 재제출 없이 이전 수락 내역을 기록합니다. 200/202는 수집 통지 접수이며 색인 또는 순위를 의미하지 않습니다.
- Google의 일반 상품은 사이트맵 및 Search Console의 정상 URL 검사 기능만 사용합니다. 수집 통지, 발견, 크롤링, 색인 결과, 순위 및 실제 전환은 독립 지표입니다.
