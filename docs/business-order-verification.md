# 사업자등록증 확인 후 온라인 자재 주문
- 적용 대상은 브랜드와 무관하게 기존 온라인 자재 주문입니다. 상품 조회·가격 노출 정책과 견적 접수는 바꾸지 않습니다. 기존 주문에는 소급하지 않습니다.
- 고객이 결제 화면에서 한 번 제출하고 지정된 담당자가 확인합니다. 원본은 비공개 Storage에 두고 주문·고객 프로필·메일에 첨부하지 않습니다. 승인 기록은 원본과 분리합니다. 심사 직후 원본을 삭제하며, 실패하면 담당자에게 재시도를 표시합니다. 담당자가 내려받은 사본은 별도로 관리·삭제해야 합니다.
- 운영 승인 모드는 review입니다. 기존 고객도 새 주문에는 확인이 필요합니다. 마이그레이션의 기본값 disabled는 기능 비활성입니다. schema/스토리지를 먼저 반영하거나 검증 환경의 프로젝트만 사용하세요. 운영 파일 제출은 담당자 및 개인정보 처리 고지를 설정하고 실제 로그인/실사용 승인 흐름을 검증하기 전 켜지 마세요.

## 운영 적용 체크리스트
1. 기존 고객 주문, 관리자 주문생성, 문의, 알림 흐름을 독립 프로젝트에서 확인합니다. 운영 Supabase를 바라보는 Vercel Preview에서 인증서나 주문을 제출하지 않습니다. 테스트는 개인정보가 전혀 없는 샘플 파일로 합니다.
2. 지정된 담당자가 실제 사이트 Supabase Auth에 로그인할 수 있고 이메일이 확인됐는지 확인합니다. 구형 관리자 UI의 로그인 표시나 공개 프로필의 role만으로 문서 조회를 부여하지 않습니다. 검증된 계정의 UUID만 dk_business_verification.reviewers에 등록합니다. 관리자 확인 화면은 /admin/business-verification이며, 접근 이중 확인은 Auth와 별도 서버 allowlist에서 실행합니다.
3. 개인정보처리방침과 제출 직전 안내에 수집 목적, 항목, 보유·삭제 기준, 제출하지 않을 때의 제한을 반영합니다. 미처리·미완료·삭제 실패 문서는 Supabase Storage API로 정리하는 운영 담당자와 기한을 지정합니다. storage.objects를 SQL로 직접 삭제하면 안 됩니다.
4. 전 단계가 통과하면 settings.mode를 review로 변경합니다. 문제가 있으면 mode를 disabled로 복구하면 새 주문은 기존 방식으로 돌아갑니다. 복구해도 이미 제출한 문서는 공개되지 않습니다.
5. 확인 순서: 신규/미인증/심사 중/반려/승인된 로그인으로 주문 권한 확인, 교차계정 원본 열람 차단, 승인 시 원본 삭제 및 재시도, 견적문의 유지. 생산 결제나 실제 문의는 검증에 쓰지 않습니다.

## 테스트
scripts/test-business-order-verification.mjs runs the migration in PGlite with a minimal Supabase model; install @electric-sql/pglite in an isolated workspace. It covers status transitions, review without approval, owner binding, anonymous traffic, certificate access/cleanup, disabled rollback, and independent inquiries. It does not replace testing against a real isolated Supabase Storage service and authenticated mobile checkout.
