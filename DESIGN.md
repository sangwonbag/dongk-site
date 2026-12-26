# DK Floor (동경바닥재) 디자인 시스템 — v2.1 검수·이행 규격

- 기준 소스: main `b6858bce1d68384da27e5292ba47661644727263` (2026-12-26 확인). React 19 / Vite / 자체 CSS / Pretendard.
- 검토 자료: 12/26 DESIGN.md(v1, 감사본)와 DESIGN_v2.md(v2, 통합 제안본). 둘을 검토하되 이 문서는 실제 코드와 목표 규격을 구분한다.
- **현재 상태:** 이 PR은 접근성 P0 일부를 좁은 범위에서 고친 첫 단계다. 아래 목표 규격 전체를 적용했다는 뜻이 아니다. 운영 배포ㆍ브라우저ㆍ전체 접근성 검수 결과가 별도로 확인되기 전 완료로 표시하지 않는다.
- 런타임 토큰의 실제 정의는 CSS다. 이 문서의 목표값은 신규/수정 화면의 기준이며, 현재 CSS에 없는 토큰을 호출하지 않는다. 기존 화면을 정리할 때 관련 파일과 테스트를 함께 변경한다. 가격/배송/결제/사업자 등록/권한/고객 데이터와 상품·시공사례·검색 URL/SEO는 시각 개선의 범위 밖이다.

## 1. 방향과 원칙

**Spruce Showroom: 따뜻한 백색의 자재 쇼룸.** 중립색으로 구조를 잡고 브라스 골드는 중요한 행동을 구별하는 한 가지 포인트로만 사용한다. 상품 리스트는 비교 가능한 밀도를, 홈·견적에는 읽기 편한 여백을 준다. 사진과 실제 자재의 품번·규격을 우선하고 장식은 정보의 정확성을 해치지 않도록 한다. 탭·필터·검색·자재 상세·무료 견적 등 기존 동선, 가격 단위 및 표시 정책을 유지한다.

## 2. 현재 구현 감사 (PR 전 기준)

| 확인 원문 | 실제 관찰 및 v1/v2 보정 |
|---|---|
| `src/styles/index.css` | `--primary:#171717`, `--bg`·`--bg-card:#FFFFFF`, `--bg-alt:#F7F7F5`, `--text:#171717`, `--text-muted:#595959`, `--text-light:#999999`, `--border:#E5E5E5`, `--point-gold:#B3925F`, `--point-orange:#B57A50`. 글로벌 focus-visible 및 accent 흰 글자는 밝은 골드 사용. `--gray`, `--shadow-xl` 등은 이 파일에 없었음. |
| `src/pages/Home/Home.css` 5–17행 / `src/app/App.jsx` | Home은 정적 import이며 `:root`에 `--point-gold:#c99c47`, `--point-gold-hover:#b88b36`, `--point-gold-light`, `--text-primary:#0f172a`, `--text-muted:#64748b` 등 전역 재정의가 존재. **hover가 전체에서 미정의라는 주장은 정정.** 글로벌 팔레트 치환은 다른 화면까지 바꿀 수 있으므로 이번 PR은 범위 밖. 상대적 CSS 로딩 순서에 의존하지 않도록 새 접근성 역할은 독립 이름을 쓴다. |
| `src/styles/index.css`, `Header.css`, `EstimateRequest.css` | 확인된 `--gray` 3곳은 버튼 배경이다. v2의 `--gray→--text-muted` 매핑을 그대로 적용하면 어두운 회색 바탕/차콜 글자 대비가 낮아짐. 배경 호환값으로 수정. `--text-main`은 Materials/Checkout 텍스트, `--intro-bg`는 IntroSplash 배경, `--shadow-xl`은 toast/PDP/Checkout 그림자 참조. |
| `index.html` / `scripts/prerender.mjs` | SPA viewport에는 `maximum-scale=1.0,user-scalable=0`가 있었음. SSG는 빌드된 HTML을 기반으로 생성. `viewport-fit=cover`는 안전 영역 때문에 유지. 별도 마루/정보센터 HTML 템플릿은 이미 확대 허용. |
| `src/components/layout/MainLayout.css`, `MobileAppHeader.css`, `MobileBottomNavigation.css` | 실제 모바일 네비 전환점 **767.98px 이하**, 상단 52px + safe area, 하단 58px + safe area. 데스크톱 예약 레이아웃은 header 80px + 공지 38px =118px. v2의 1024px/56px 가정은 현 레이아웃에 그대로 적용 금지. 상품 그리드 991/1199/1023/1440 등 추가 분기 존재. |
| `MobileAppHeader.jsx`, `Home.jsx`, `Materials.jsx`, `EstimateRequest.jsx`, `MaterialDetail.jsx` | 모바일 공통 헤더가 h1이고 각 자재찾기/견적/상품 상세에도 h1. Home에는 이미 `실제 시공사례` h1이 존재(홈 h1 0개라는 v1 진술과 다름). 홈의 대표 heading은 별도 홈 작업에서 검토하고, 장바구니/계정/샘플북 등 다른 경로는 각각 실제 본문 heading을 감사해야 함. 정적 SEO snapshot의 h1은 별도 유지. |
| `src/homeScreenGuide.js`, `CookieConsentBanner.jsx` | 설치 안내는 native dialog, 일반 닫기는 재노출 가능(명시적 '다시 보지 않기'만 localStorage에 기록). 쿠키는 독립 800ms 타이머. 둘의 동시 노출 가능성은 코드에서 확인되지만 사용자 환경 재현 미실시. 계약된 동의 정책은 유지하고 별도 UI 큐 검토 필요. |
| `Home.css`, `MaterialDetail.css` | 실제 이미지 비율은 4:3, 1:1, 16:9, 16:10 등 다양. 1:1 스와치나 800px 원본은 목표이지 검증되지 않은 기존 모든 자산 조건이 아님. |

파일 전체의 정확한 색상/폰트/transition 사용 횟수 및 동적 대비는 별도 전수 검사를 수행한 뒤 기록한다. v1/v2의 관찰 횟수를 현 버전의 전수 검증 수치로 사용하지 않는다.

## 3. 색상과 의미 (목표 규격)

| 역할 | 기준값 | 사용 조건 |
|---|---|---|
| 메인 / 강한 텍스트 / 메인 버튼 | #171717 | 흰색 배경 17.93:1, 웜화이트 16.71:1 |
| 메인 hover | #000000 | 차콜 버튼에 흰 글자 |
| 표면 / 보조 표면 | #FFFFFF / #F7F7F5 | 실제 호환 변수 `--bg`, `--bg-card`, `--bg-alt` |
| 보조 글자 | #595959 | 흰색 7.00:1, 웜화이트 6.53:1 |
| 약한 캡션 | #737373 | 흰색만 4.74:1; 웜화이트 4.42:1이므로 그때 #595959 |
| 비활성 장식 | #999999 | 활성 입력의 읽을 수 있는 안내/placeholder나 본문으로 사용 금지. 실제 disabled 여부 확인 |
| 경계/가벼운 분리선 | #E5E5E5 / #EDEDEA | 정보 없는 장식 분리선. 컨트롤 상태를 색/경계로만 전달하는 경우 3:1 검토 |
| 브랜드 골드 | #B3925F | 차콜 글자 6.14:1. 흰 글자 2.92:1로 금지 |
| 골드 hover / active (차콜 글자) | #A3834F / #9A7B47 | 각각 5.05:1, 4.52:1. hover/active 상태마다 실제 대비 재검사 |
| Dark brass (흰 글자 및 밝은 표면의 텍스트/포커스) | #8A6B38 | 흰색 4.95:1, 웜화이트 4.62:1, 차콜 배경 3.62:1 |
| Dark brass hover / active (흰 글자) | #7F6132 / #6F5429 | 각각 5.74:1, 7.06:1 |
| 선택 칩 옅은 골드 표면 | #FBF7EE | #8A6B38 글자 및 테두리와 4.63:1 |
| 보조 클레이 | #B57A50 | 장식용; 흰색 3.58:1이라 본문 텍스트로 금지 |
| 성공 / 위험 / 정보 | #2E7D32 / #C62828 / #1565C0 | 흰색과 5.13:1 / 5.62:1 / 5.75:1. 상태는 색상 외 아이콘/텍스트로 표시 |
| 경고 | #D84315 / 경고 텍스트 #B23A12 | 밝은 원색 4.44:1로 일반 글자에는 #B23A12(5.99:1 on white) |
| 카카오톡 / 브라우저 테마 | #FEE500 / #3A2A1E | 카카오 노랑과 차콜 14.02:1. 테마 브라운은 기존 manifest/viewport 테마에 맞춤 |

대비는 sRGB 상대휘도의 `(Lighter + 0.05) / (Darker + 0.05)`로 계산했다. WCAG 2.2 AA 일반 텍스트 4.5:1, 큰 텍스트 3:1, 의미 있는 비텍스트 대비 3:1 기준이며 배경 이미지/투명 레이어의 실측은 별도 수행한다.

### 단일 골드 시스템과 슬레이트 이행

- 신규/수정 컴포넌트의 밝은 골드에는 차콜 글자만, 흰 글자는 dark brass만 사용. `#C99C47`과 그 파생 그라데이션은 역할별 매핑 후 폐기한다. 기존 Home :root 전체를 무작정 바꾸지 않는다.
- 쿨 슬레이트는 목표상 `#0F172A→#171717`, `#1E293B→#262626`, `#334155→#404040`, `#475569→#595959`, `#64748B→#737373`(흰 배경), `#E2E8F0→#E5E5E5`, `#F8FAFC→#F7F7F5`로 정리한다. 해당 값이 색상 역할별로 맞는지 확인하고 토큰으로 선언한다. 원본 상품 이미지 색상·브랜드 로고·공식 결제 브랜드 색은 치환 대상 아님.
- 현재 적용한 독립 역할: `--dk-design-gold`(#B3925F), `--dk-design-gold-hover`(#A3834F), `--dk-design-gold-strong`(#8A6B38), `--dk-design-focus`(#8A6B38), `--dk-design-gold-tint`(#FBF7EE). `--text`는 #171717. 기존 `--point-gold-hover`에 dark brass fallback을 정의했어도 Home 전역 정의가 남아 있으므로 접근성을 개선하는 신규/변경 셀렉터에는 독립 역할을 직접 사용한다.
- 호환 변수: `--gray:var(--bg-alt)`(현재 배경 용도), `--intro-bg:var(--bg-alt)`, `--border-light:#EDEDEA`, `--text-main:var(--text)`, `--shadow-xl:0 16px 32px rgba(0,0,0,.10)`. 이는 누락값의 안전한 디폴트이며 전체 스타일의 미정의 참조 0건을 단정하지 않는다. 각 레거시 참조를 역할에 맞게 치환한 뒤 alias 삭제.

## 4. 타이포·간격·레이아웃 (목표 규격)

| 텍스트 토큰(이행시 추가) | 글자 크기 | 권장 굵기/용도 |
|---|---:|---|
| caption | 13px | 400/500, 캡션·정보칩 |
| body | 15px | 400/500, 본문·폼; 모바일 입력 자동 확대가 문제면 16px 예외 |
| title | 18px | 600/700, 상품명·소제목 |
| heading | 22px | 700, 섹션·가격 강조 |
| page | 28px | 700, 페이지 H1 |
| display | 36px | 700, 헤드라인 |

Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Roboto, sans-serif; 본문 line-height 1.6, 제목 1.35, display 1.25; letter-spacing -0.02em. 가격/숫자/수량은 tabular nums. 현재 사이트의 단위 및 가격 분리 표시는 유지. 위 값은 목표이며 이 PR에서 기존 모든 폰트를 변경하지 않는다.

- 간격 목표: 4/8/12/16/24/32/48/64px, 카드 padding 16px 데스크톱·12px 모바일. 기존 `.container` max 1280px, padding 24px(모바일 16px)는 보존.
- 라디우스 목표: 2/4/6/8/9999px(기존 토큰 이름 `--radius-sm/md/lg/xl/full`). 현재 모바일 media에서 md=6, lg=8 오버라이드가 있음. 터치 영역 확인 없이 값 일괄 변경 금지.
- 브레이크포인트 목표: 640/768/1024/1280px. **768px에서 모바일 헤더/하단탭 전환 유지**; 1024px는 넓은 콘텐츠 분기용이지 네비 변경 지시 아님. 기존의 480/600/991/1023/1199/1440 등 분기는 명시적으로 검수 후 통합.
- 실제 safe-area: 모바일 헤더 52px, 하단탭 58px, 본문의 기존 offset 보존. 데스크톱 헤더 공지 포함 118px 확보. iOS/Android notch 및 320/375/390/768/1024/1280/1440px에서 스크롤 및 오버랩을 검증한다.
- 그림자 목표 4단계. 현재 실제 sm=0 1px 2px rgba(0,0,0,.04), md=0 4px 12px rgba(0,0,0,.05), lg=0 12px 24px rgba(0,0,0,.08), xl 위 호환 정의. 각 단계의 변경은 카드/모달 상태를 함께 확인한다.

## 5. 컴포넌트 및 상태 규격

| 컴포넌트 | 목표 |
|---|---|
| 메인 버튼 | 차콜/흰 글자, hover #000; 15px/600, 라디우스 4px, 모바일 48px hit area 목표 |
| 골드 버튼 | 위 브랜드 골드/차콜, 강조 흰 글자가 필요한 경우 dark brass/흰 글자. 하나의 섹션에서 골드 강조 행동 하나. |
| 보조/ghost | 웜화이트/차콜·경계선. hover #E5E5E5, disabled 속성과 안내를 함께 유지. |
| 필터/카테고리 칩 | 선택 상태를 텍스트와 표시로 전달. 옅은 골드/강한 브라스 또는 차콜/흰색. 카드와 동일한 실제 필터 흐름 유지. |
| 입력/폼 | 명시적인 접근 가능한 이름(가능하면 보이는 label). 오류는 텍스트+아이콘, aria-invalid/describedby. placeholder가 이름을 대체하지 않음. 포커스 2px ring + 2px offset, 주변 배경 대비 확인. |
| 상품 카드 | 실제 상품이미지/제조사·품번/제품명/규격/실제 단위·가격·담기. 제목 링크와 별도 담기 버튼. 가짜 뱃지·임의 가격단위·중첩 인터랙션 금지. 기존 배송 정책 그대로. |
| 배지 | 정보칩, 상태칩, 수량 배지를 분리. 13px 권장, 배치/폭/99+ 등 해당 레이아웃 실측 후 변경. |
| 네비 | 고정 모바일 상단·하단탭의 기존 위치/링크/아이콘을 보존. 검색 필드 이름 부여. 화면 전체에서 본문을 대표하는 h1 하나(장식적 헤더는 heading 아닌 요소). SEO prerender/hydration 각각 확인. |

| 상태 | 목표 |
|---|---|
| default | 역할대로 대비가 확보된 색상/크기 |
| hover | 포인터 hover 가능한 환경에서만; 레이아웃 흔들림 없음 |
| active/selected | 더 진한 동일 역할 색, 체크/선택 상태/텍스트가 색상을 보조 |
| focus-visible | 다크 브라스 2px + 2px offset; 다양한 배경·forced colors에서 대비와 잘림 검증 |
| disabled | 실제 disabled 또는 올바른 aria-disabled 및 이벤트 가드; 읽어야 하는 상태 메시지는 정상 대비 |
| loading | 텍스트와 진행 상태, 필요한 경우 aria-busy. 버튼 크기 유지, 중복 제출 방지 로직 유지 |

48×48 CSS px 터치 영역·인접 컨트롤 8px 간격은 **DK Floor 내부 설계 목표**다. WCAG 2.2 AA 기준 2.5.8은 24×24 CSS px 또는 해당 간격/예외 조건, AAA 2.5.5는 44×44가 기준이다. 내부 목표 미충족과 공식 AA 미충족을 구분한다. 기존 모든 버튼의 실제 크기는 전수 측정하지 않았다.

## 6. 레이어·동작·이미지 (이행 목표)

- 레이어 목표의 의미 순서: 배경(-1), 정상(0), 카드(10), sticky(100), 상단헤더(200), 하단탭(300), 플로팅(400), 쿠키(500), 모달(600), toast(700). **현재 실제 CSS는 999/1000/9999/10000 및 native dialog top layer를 사용한다.** 값만 일괄 변경하면 결제/약관/검색/알림을 가릴 수 있으므로 모달별 동작 검수와 함께 전환한다.
- 설치 안내와 쿠키 동의는 하나의 온보딩 큐 목표(사용자가 닫은 뒤 다음 안내). 기존 '다시 보지 않기' 의미 및 통계 동의/거부 저장 로직 유지. 일반 '닫기'의 재노출 주기는 사용자 경험 검토 후 확정; 현재 조건 변경하지 않음. 동의하지 않은 사용자의 데이터 수집 금지. 겹치는 상담 버튼을 단일 FAB로 합치는 것은 별도 모바일 디자인 승인 및 전화/카카오톡/견적 검증 이후.
- 모션 목표: explicit background-color/border-color/color/box-shadow/transform (transition all 신규 금지). 100/150/200/250ms, easing cubic-bezier(0.16,1,0.3,1). `prefers-reduced-motion`일 때 비필수 움직임을 끄되 내용을 숨기거나 로딩 완료를 위조하지 않는다. JS carousel은 타이머와 수동 이전·다음/일시정지를 함께 검토한다. 이번 PR에서 toast 및 공통 버튼만 감소 모션 처리.
- 상품 타일/스와치 목표 1:1 (object-fit: cover, stretch 금지), 홈 프로모션 16:9/4:5, 컬렉션 3:1/16:9, 설명 이미지 4:3. **원본 실제 자재 패턴/우드/사각 2×2 배열/치수를 보존**, 800px 이상 원본 선호는 신규 자산에 적용 가능한 경우만. 기존 비율의 일괄 크롭 금지. 제품명/브랜드/품번 alt는 확인된 정보만; 장식 이미지는 alt 빈 문자열; 의미 있는 스와치는 색상명과 선택 상태를 함께 표시. CLS를 막는 width/height나 aspect-ratio, 이미지 로딩 조건/실제 모바일 가독성 측정.

## 7. 변경 및 남은 작업 우선순위

| 순위 | 항목 | 이번 PR 상태 / 후속 검수 |
|---|---|---|
| P0 | 줌 잠금 | SPA viewport 확대 잠금 제거, safe-area 유지. 실제 iOS/Android pinch zoom 및 SSG 운영 HTML은 배포 후 확인 필요. |
| P0 | 골드/흰 글자·포커스 | index 공통 accent/toast/배지, 견적 submit, 헤더 검색 focus/hover, 자재 선택 칩/검색 CTA의 확인된 CSS를 독립 역할로 교정. #8A6B38 ring. **Home 그라데이션/상세 CTA 등 다른 기존 값은 미변경**, 페이지 전체 대비·hover·disabled 상태 시험 필요. |
| P0 | 누락 변수 | 확인된 alias 5개 및 point-gold-hover fallback 정의. Home 전역 재정의는 존재; 마이그레이션 미완료. |
| P0 | Heading / 검색 이름 | `MobileAppHeader`에서 자재찾기·상품 상세·견적(/estimate, /quote) 본문 H1과 중복되는 모바일 헤더 heading만 제거(같은 타이포 유지). Header 검색 aria-label 추가. 홈 및 그 외 라우트 heading은 검증 후 별도 정리. 정적 SEO 내용 손대지 않음. |
| P0 | 약한 회색 텍스트 | 목표 정리; 기존 배경/본문/아이콘별 검증 후 변경. Home의 #64748b 등 전역 override 포함 미완료. |
| P0 | 터치 타깃 48px | 내부 목표. 기존 공통 min 44px, 모바일 44px header, chip 등 실제 치수 확인 후 단계별 조정. 일괄 증대 미실시. |
| P0 | 온보딩/모달 겹침 | 코드 원인 확인, 재현·동의 정책 검수 이후 별도 변경. |
| P1 | typography, spacing, radius, breakpoints, shadow | 단계별 이행 목표 채택, 이번 PR 대규모 치환 없음. |
| P1 | explicit transitions, reduced motion, 헤더 비침, 이미지 CLS | 공통 버튼/toast만 reduced motion 처리. Home carousel 및 모든 JS/CSS motion, 이미지 비율, 실제 헤더 상태는 미완료. |
| P1 | 자재 개수 불일치 | v1에 보고된 항목; 공급 데이터/필터/더보기 집합 일치 여부 읽기 검증 전 수정 금지. |
| P2 | z-index 토큰화, 배지 치수, UI 일관성 | 레이어·상태 규격 사용. 실제 상호작용 회귀 시험 필요. |

## 8. 신규/변경 화면 검수 체크리스트

1. 색 역할·배경·상태별 대비, 키보드 focus, 필드 접근 이름, 모바일 hit area와 잘림. 위의 제한된 소스 검수는 Lighthouse/axe 통과를 대신하지 않는다.
2. 모바일/desktop에서 기존 메뉴·자재검색(필터/검색/품번)·샘플북·상품상세·장바구니·무료 견적·로그인 화면을 이동 및 조회. 실제 문의, 주문, 결제는 생성하거나 고객 자료를 수정하지 않는 테스트를 우선한다. 결제·로그인 실제 테스트가 필요한 경우 분리된 테스트 환경/승인 절차 따름.
3. 정적 SEO와 클라이언트 route의 대표 H1, sitemap·canonical·robots·공개 URL, 기존 사이트맵 생성/검증 스크립트 통과. 가격/배송/결제 정책의 회귀 없음. 제품 사진의 비율이나 실색을 디자인 목적으로 변경하지 않음.
4. CSS에서 기존 literal/var 사용을 읽기 검수하고, 신규 변경에 범위 밖 slate/gold/transition-all 도입 금지. 단순 grep의 기존 drift를 실패라며 전 파일을 무단 변경하지 않는다. 전수 검수 이후에만 0건 목표를 보고.
5. `node --test tests/designAccessibility.test.mjs`, `npm run test:seo`, `npm run build` 및 preview 확인. 이 테스트의 소스 단위 검증에서 모든 런타임 WCAG 준수 또는 기기 통과를 추론하지 않는다. 실제 확인 못한 기능은 따로 적는다.

WCAG 기준: [색 대비 최소](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [비텍스트 대비](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [텍스트 크기 조정](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html), [터치 영역 최소](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [향상 터치 영역](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html).
