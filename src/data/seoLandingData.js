// src/data/seoLandingData.js
// 검색엔진 전용 카테고리·브랜드·시공 랜딩페이지 메타데이터 및 필터 정의
// 모든 규격·브랜드 정보는 실제 등록 DB 및 제조사 공식 카탈로그 기준이며 비공개 가격은 포함하지 않습니다.

export const SEO_LANDING_CONFIGS = {
  // ================= 카테고리 페이지 =================
  '/flooring': {
    path: '/flooring',
    type: 'category',
    title: '바닥재 종류·브랜드별 비교 및 도매 판매·시공 안내 | 동경바닥재',
    description:
      '데코타일, 장판, 마루, 벽지, 카페트타일 등 국내 주요 브랜드 바닥재를 규격·용도별로 비교하세요. 경기 하남 물류창고 직출고, 전국 화물 배송 및 전문 시공업체 연계.',
    h1: '바닥재 전 브랜드 비교 · 도매 납품 및 시공 안내',
    lead: 'KCC, 동신, LX하우시스, 재영, 녹수, 현대, 이건마루, 동화마루 등 국내 대표 바닥재·벽지 정품 자재를 한곳에서 비교하고 자재 납품부터 전문 시공 연계까지 진행할 수 있습니다.',
    filter: { category: null, brand: null },
    materialsQuery: '/materials',
    features: [
      '데코타일·장판·마루·벽지·카페트타일·부자재 전 카테고리 정품 취급',
      '경기 하남 물류창고 직출고 및 전국 화물(대신·경동)·직배송 지원',
      '데코타일 50평(50박스) 이상 무료배송 정책 운영',
      '일반 소비자·인테리어 업체·시공기사 대상 도소매 공급 및 시공 연계',
    ],
    specsTable: [
      { label: '데코타일', thickness: '3.0T / 5.0T', size: '457.2×457.2 / 600×600 / 184×950mm', usage: '사무실·상가·학원·매장·주거' },
      { label: '장판 (PVC 시트)', thickness: '1.8T ~ 5.0T', size: '폭 1,830mm (m 단위 절단)', usage: '아파트·주택·원룸·어린이/반려동물 공간' },
      { label: '마루 (강마루·원목)', thickness: '6.2T ~ 14T', size: '브랜드·라인업별 상이', usage: '아파트 거실·침실·고급 주거 리모델링' },
      { label: '카페트타일', thickness: '5.5T ~ 7.0T', size: '500×500mm 등', usage: '오피스·회의실·복도·상업시설' },
    ],
    relatedGuides: ['flooring-types', 'vinyl-vs-decotile', 'wholesale-guide', 'diy-flooring'],
    relatedLinks: [
      { label: '데코타일 전체 보기', to: '/decotile' },
      { label: '장판 전체 보기', to: '/vinyl' },
      { label: '마루 전체 보기', to: '/wood-flooring' },
      { label: '벽지 전체 보기', to: '/wallpaper' },
      { label: '카페트타일 보기', to: '/carpet-tile' },
    ],
  },

  '/decotile': {
    path: '/decotile',
    type: 'category',
    title: '데코타일 종류·규격·브랜드별 상품 비교 | 동경바닥재',
    description:
      'KCC 센스타일, 동신 아트타일, LX하우시스, 재영, 녹수, 현대 데코타일 450각·457각·600각·우드 규격 비교. 접착식 데코타일 50평 이상 무료배송 및 전국 직출고.',
    h1: '데코타일 브랜드·규격별 비교 및 도매 판매',
    lead: '상업공간·사무실·매장·현관·주거용까지 가장 폭넓게 사용되는 LVT 데코타일을 브랜드(KCC·동신·LX·재영·녹수·현대)와 규격(450각·600각·우드)별로 비교해 보세요.',
    filter: { category: '데코타일', brand: null },
    materialsQuery: '/materials?category=%EB%8D%B0%EC%BD%94%ED%83%80%EC%9D%BC',
    features: [
      '450각(457.2×457.2mm), 600각(600×600mm), 우드 플랭크(184×950mm) 전 규격 보유',
      '우드·콘크리트·스톤·테라죠·대리석·우븐·카펫 등 다양한 질감 패턴',
      '부분 손상 시 해당 타일만 낱개 교체가 가능해 유지관리 경제적',
      '데코타일 50평(50박스) 이상 주문 시 무료배송 적용',
    ],
    specsTable: [
      { label: '450각 (정밀 457각)', thickness: '3.0T', size: '457.2 × 457.2mm', usage: '16매 / 박스 (약 3.31~3.34㎡, 1평)' },
      { label: '600각 대형 사각', thickness: '3.0T / 5.0T', size: '600 × 600mm', usage: '9매 / 박스 (약 3.24㎡)' },
      { label: '우드 플랭크', thickness: '3.0T', size: '184 × 950mm', usage: '19매 / 박스 (약 3.32㎡)' },
      { label: 'OA·비접착(센스레이 등)', thickness: '5.0T', size: '450×450 / 600×600mm', usage: '오피스·이중바닥(OA) 전용' },
    ],
    relatedGuides: ['decotile-sizes', 'decotile-price', 'entrance-decotile', 'kcc-trendy-vs-pro'],
    relatedLinks: [
      { label: 'KCC 데코타일', to: '/brands/kcc' },
      { label: '동신 데코타일', to: '/brands/dongshin' },
      { label: 'LX 데코타일', to: '/brands/lx' },
      { label: '재영 데코타일', to: '/brands/jaeyoung' },
      { label: '녹수 데코타일', to: '/brands/nox' },
      { label: '데코타일 시공 안내', to: '/installation/decotile' },
    ],
  },

  '/vinyl': {
    path: '/vinyl',
    type: 'category',
    title: '장판·바닥장판 두께별 상품 비교 및 시공 안내 | 동경바닥재',
    description:
      'LX하우시스, KCC, 현대 장판 1.8T·2.0T·2.2T·2.7T·3.2T·4.5T·5.0T 두께별 특징 비교. 아파트·주택·원룸 바닥장판 자재 판매 및 전문 시공 연계.',
    h1: '장판 · 바닥장판 두께별 비교 및 시공 안내',
    lead: '열전도율이 우수하고 이음매 관리가 편한 PVC 롤 바닥재(장판)를 1.8T 실속형부터 4.5T~5.0T 프리미엄 차음 장판까지 두께와 브랜드별로 비교하세요.',
    filter: { category: '장판', brand: null },
    materialsQuery: '/materials?category=%EC%9E%A5%ED%8C%90',
    features: [
      '1.8T · 2.0T · 2.2T · 2.7T · 3.2T · 4.5T · 5.0T 전 두께 라인업 취급',
      '온돌 난방 효율이 우수하며 물걸레 청소 및 위생 관리 편리',
      '아이·반려동물 가정에는 쿠션감이 뛰어난 2.7T~5.0T 고탄성 장판 권장',
      'm 단위 정밀 절단 공급 및 수도권·전국 전문 시공팀 연계 가능',
    ],
    specsTable: [
      { label: '1.8T ~ 2.0T 실속형', thickness: '1.8T / 2.0T', size: '폭 1,830mm', usage: '원룸·임대주택·전월세 가성비 시공' },
      { label: '2.2T 표준 주거형', thickness: '2.2T', size: '폭 1,830mm', usage: '아파트·빌라 일반 주거 표준 사양' },
      { label: '2.7T ~ 3.2T 쿠션형', thickness: '2.7T / 3.2T', size: '폭 1,830mm', usage: '보행감·생활소음 저감 주거 공간' },
      { label: '4.5T ~ 5.0T 프리미엄', thickness: '4.5T / 5.0T', size: '폭 1,830mm', usage: '층간소음 완화·어린이/반려동물 가정' },
    ],
    relatedGuides: ['vinyl-thickness', 'vinyl-vs-decotile', 'apartment-flooring', 'diy-flooring'],
    relatedLinks: [
      { label: 'LX 장판 보기', to: '/brands/lx' },
      { label: '장판 시공 안내', to: '/installation/vinyl' },
      { label: '데코타일 비교', to: '/decotile' },
      { label: '견적문의 바로가기', to: '/estimate' },
    ],
  },

  '/wood-flooring': {
    path: '/wood-flooring',
    type: 'category',
    title: '마루·강마루·원목마루 브랜드별 상품 비교 | 동경바닥재',
    description:
      '이건마루, 동화마루, 구정마루 등 국내 대표 강마루·천연마루·원목마루 규격과 패턴을 비교하고 자재 납품 및 전문 마루 시공을 문의하세요.',
    h1: '마루 · 강마루 · 원목마루 브랜드별 비교',
    lead: '친환경 SE0 등급 내수 합판 기반의 강마루·천연마루·원목마루를 이건마루·동화마루·구정마루 브랜드별로 비교하고 현장 조건에 맞는 제품을 선택하세요.',
    filter: { category: '마루', brand: null },
    materialsQuery: '/materials?category=%EB%A7%88%EB%A3%A8',
    features: [
      '이건마루(세라·그린·포레스타·라르고), 동화마루, 구정마루 정품 취급',
      '고강도 HPM 표면으로 생활 스크래치와 찍힘에 강한 강마루 라인업',
      '우드 텍스처뿐만 아니라 사각 스톤·대형 광폭 패턴까지 다양하게 구성',
      '기존 바닥 철거 여부 및 수평 상태에 맞춘 전문 시공 상담 연계',
    ],
    specsTable: [
      { label: '일반 강마루', thickness: '6.2T ~ 7.5T', size: '95~165 × 800~1,200mm', usage: '아파트·빌라 주거 전체 시공' },
      { label: '프리미엄·광폭 강마루', thickness: '10.5T', size: '165~230 × 1,200~2,430mm', usage: '넓은 거실·신축/리모델링' },
      { label: '사각 스톤 강마루', thickness: '7.5T ~ 10.5T', size: '395×800 / 597×597mm', usage: '모던 거실·쇼룸·상업공간' },
      { label: '천연·원목마루', thickness: '10.5T ~ 14T', size: '165~240 × 1,200~2,200mm', usage: '프리미엄 주거·고급 주택' },
    ],
    relatedGuides: ['flooring-types', 'apartment-flooring', 'pet-flooring'],
    relatedLinks: [
      { label: '이건마루 보기', to: '/brands/eagon' },
      { label: '동화마루 보기', to: '/brands/dongwha' },
      { label: '장판 비교하기', to: '/vinyl' },
    ],
  },

  '/wallpaper': {
    path: '/wallpaper',
    type: 'category',
    title: '벽지·실크벽지·합지벽지 브랜드별 비교 및 도매 | 동경바닥재',
    description:
      'LX벽지, 개나리벽지, 서울벽지, 신한벽지, 디아이디(DID) 벽지 실크·합지 패턴과 상품번호를 검색하고 도매 단가로 납품받으세요.',
    h1: '벽지 · 실크벽지 · 합지벽지 브랜드별 비교',
    lead: 'LX, 개나리, 서울, 신한, DID 등 주요 제조사의 실크·합지 벽지를 상품번호로 빠르게 조회하고 바닥재와 함께 원스톱으로 납품받으실 수 있습니다.',
    filter: { category: '벽지', brand: null },
    materialsQuery: '/materials?category=%EB%B2%BD%EC%A7%80',
    features: [
      'LX·개나리·서울·신한·디아이디 국내 주요 벽지 브랜드 전 품목 검색',
      '실크벽지(폭 106cm) 및 소폭/광폭 합지벽지 규격별 조회',
      '상품번호 단독 검색(하이픈·띄어쓰기 무관) 지원',
      '바닥재와 동시 발주로 인테리어 현장 자재 수급 효율화',
    ],
    specsTable: [
      { label: '실크벽지', thickness: 'PVC 코팅', size: '1.06m × 15.6m (약 5평/롤)', usage: '아파트·주택 거실/방 고급 마감' },
      { label: '광폭 합지벽지', thickness: '종이 합지', size: '0.93m × 17.75m (약 5평/롤)', usage: '실속형 주거·임대주택 도배' },
      { label: '소폭 합지벽지', thickness: '종이 합지', size: '0.53m × 12.5m (약 2평/롤)', usage: '원룸·부분 보수·셀프 도배' },
    ],
    relatedGuides: ['wholesale-guide', 'apartment-flooring'],
    relatedLinks: [
      { label: 'LX 제품 전체 보기', to: '/brands/lx' },
      { label: '자재찾기에서 벽지 검색', to: '/materials?category=%EB%B2%BD%EC%A7%80' },
    ],
  },

  '/carpet-tile': {
    path: '/carpet-tile',
    type: 'category',
    title: '카페트타일 사무실·상업공간 제품 비교 | 동경바닥재',
    description:
      '스완, 코오롱 카페트타일 정품 규격·색상 비교. 흡음성과 보행감이 뛰어난 오피스·회의실·상업공간용 타일카페트 도매 공급.',
    h1: '카페트타일 · 오피스·상업공간 바닥재 비교',
    lead: '흡음 효과와 발소리 저감, 부분 교체 편의성이 뛰어난 스완·코오롱 카페트타일을 사무실·회의실·공용공간 용도에 맞게 비교해 보세요.',
    filter: { category: '카페트타일', brand: null },
    materialsQuery: '/materials?category=%EC%B9%B4%ED%8E%98%ED%8A%B8%ED%83%80%EC%9D%BC',
    features: [
      '스완·코오롱 정품 타일카페트 다양한 컬러·스트라이프·텍스처 패턴 보유',
      '보행 소음 및 울림을 줄여 사무실·회의실·학원 환경에 최적화',
      '오염·손상 발생 시 해당 타일만 간편하게 부분 교체 가능',
      '전용 본드 및 카페트 분리대 등 부자재 일괄 주문 지원',
    ],
    specsTable: [
      { label: '스완 타일카페트', thickness: '표준 파일', size: '500 × 500mm', usage: '16매/박스 (4㎡, 약 1.21평)' },
      { label: '코오롱 타일카페트', thickness: '상업용 고밀도', size: '500 × 500mm', usage: '오피스·회의실·호텔·공용부' },
    ],
    relatedGuides: ['office-decotile', 'commercial-flooring', 'wholesale-guide'],
    relatedLinks: [
      { label: '데코타일 비교', to: '/decotile' },
      { label: '부자재 보기', to: '/accessories' },
    ],
  },

  '/accessories': {
    path: '/accessories',
    type: 'category',
    title: '바닥재 부자재·데코타일 본드·실리콘·분리대 | 동경바닥재',
    description:
      '데코타일 전용 접착제(본드 10kg·4kg·2kg), 실리콘, 경계 분리대, 계단 논슬립 등 바닥재 시공 필수 부자재를 자재와 함께 주문하세요.',
    h1: '바닥재 부자재 · 본드 · 분리대 · 마감재 안내',
    lead: '시공 품질과 하자 예방을 위해 바닥재 종류와 현장 환경(온돌/비난방·습도)에 맞는 전용 접착제와 마감 부자재를 정확히 선택하세요.',
    filter: { category: '부자재', brand: null },
    materialsQuery: '/materials?category=%EB%B6%80%EC%9E%90%EC%9E%AC',
    features: [
      '데코타일·장판·카페트타일 전용 본드 (10kg / 4kg / 2kg) 구비',
      '알루미늄/PVC 일자·L자·카페트 경계 분리대 및 계단 논슬립',
      '투명·반투명 마감 실리콘 및 시공 보조 자재 일괄 공급',
      '자재 주문 시 필요 수량 상담 및 동시 출고 지원',
    ],
    specsTable: [
      { label: '수성/아크릴 본드 (10kg)', thickness: '표준 도포량', size: '약 25~30㎡ (약 8~10평) 시공', usage: '일반 상업·주거 데코타일' },
      { label: '소용량 본드 (4kg / 2kg)', thickness: '부분·소규모용', size: '약 2~4평 시공', usage: '현관·소형 매장·셀프 시공' },
      { label: '분리대·논슬립·실리콘', thickness: '마감 부자재', size: '규격별 선택', usage: '문턱 단차·출입구 마감·계단 안전' },
    ],
    relatedGuides: ['diy-flooring', 'entrance-decotile', 'decotile-quantity'],
    relatedLinks: [
      { label: '데코타일 보기', to: '/decotile' },
      { label: '장판 보기', to: '/vinyl' },
    ],
  },

  // ================= 브랜드 페이지 =================
  '/brands/kcc': {
    path: '/brands/kcc',
    type: 'brand',
    title: 'KCC 데코타일 센스타일 트랜디·프로·센스레이 제품 목록 | 동경바닥재',
    description:
      'KCC글라스 홈씨씨 정품 데코타일 센스타일 트랜디, 센스타일 프로, 센스레이 450각·600각·우드 전 품목 규격·이미지·주의사항 확인 및 50평 이상 무료배송.',
    h1: 'KCC 데코타일 (센스타일 트랜디 · 프로 · 센스레이)',
    lead: '동경바닥재에서 취급하는 KCC글라스 홈씨씨 정품 LVT 데코타일 전 라인업입니다. 제품번호·패턴·규격을 비교하고 도매 공급 및 시공 상담을 받아보세요.',
    filter: { category: '데코타일', brand: 'KCC' },
    materialsQuery: '/materials?category=%EB%8D%B0%EC%BD%94%ED%83%80%EC%9D%BC&brand=KCC',
    features: [
      '센스타일 트랜디 (450각·600각·우드): 합리적 가격과 최신 콘크리트·테라죠·우븐 패턴',
      '센스타일 프로 (450각·600각·우드): 고내마모 UV 코팅과 항균 기능의 프리미엄 상업용 LVT',
      '센스레이 5.0T: 비접착/OA 이중바닥 및 중보행 오피스 특화 라인업',
      'KCC 데코타일 50평(50박스) 이상 무료배송 지원',
    ],
    specsTable: [
      { label: '센스타일 트랜디 450각', thickness: '3.0T', size: '457.2 × 457.2mm', usage: '16매/박스 (3.34㎡)' },
      { label: '센스타일 트랜디 600각', thickness: '3.0T', size: '600 × 600mm', usage: '9매/박스 (3.24㎡)' },
      { label: '센스타일 트랜디 우드', thickness: '3.0T', size: '184 × 950mm', usage: '19매/박스 (3.32㎡)' },
      { label: '센스타일 프로 / 센스레이', thickness: '3.0T / 5.0T', size: '457.2각 · 600각 · 우드', usage: '상업시설·사무실·교육시설' },
    ],
    relatedGuides: ['kcc-trendy-vs-pro', 'decotile-sizes', 'decotile-price'],
    relatedLinks: [
      { label: '동신 데코타일 보기', to: '/brands/dongshin' },
      { label: 'LX 제품 보기', to: '/brands/lx' },
      { label: '데코타일 전체 보기', to: '/decotile' },
    ],
  },

  '/brands/dongshin': {
    path: '/brands/dongshin',
    type: 'brand',
    title: '동신 데코타일 아트타일·아트하우스·아트에코차음 제품 목록 | 동경바닥재',
    description:
      '동신포리마 정품 데코타일 아트타일, 아트하우스, 아트에코차음, OA타일 전 품목 규격과 상품번호(DS·AH·CH·OA)를 확인하고 도매 구매하세요.',
    h1: '동신 데코타일 (아트타일 · 아트하우스 · 아트에코차음)',
    lead: '현장 시공성과 내구성으로 인테리어·시공업체에서 꾸준히 선택받는 동신포리마 데코타일 전 라인업을 규격·코드별로 확인하세요.',
    filter: { category: '데코타일', brand: '동신' },
    materialsQuery: '/materials?category=%EB%8D%B0%EC%BD%94%ED%83%80%EC%9D%BC&brand=%EB%8F%99%EC%8B%A0',
    features: [
      '아트타일(DS/450각·600각·우드): 상업·사무실 표준 베스트셀러 라인업',
      '아트하우스(AH): 주거 및 고급 상업공간에 어울리는 자연스러운 우드·스톤 패턴',
      '아트에코차음(CH): 보행감과 차음 성능을 강화한 친환경 바닥재',
      '동신 OA타일: 사무실 액세스플로어(이중바닥) 전용 규격',
    ],
    specsTable: [
      { label: '동신 457각 / 우드', thickness: '3.0T', size: '457.2×457.2 / 184×950mm', usage: '상업·사무실·매장 표준' },
      { label: '동신 600각', thickness: '3.0T', size: '600 × 600mm', usage: '모던 콘크리트·스톤 연출' },
      { label: '아트하우스 / 아트에코차음', thickness: '3.0T / 차음형', size: '사각·우드 규격', usage: '주거·병원·학원·사무실' },
    ],
    relatedGuides: ['decotile-sizes', 'office-decotile', 'hospital-flooring'],
    relatedLinks: [
      { label: 'KCC 데코타일 보기', to: '/brands/kcc' },
      { label: '재영 데코타일 보기', to: '/brands/jaeyoung' },
      { label: '데코타일 전체 보기', to: '/decotile' },
    ],
  },

  '/brands/lx': {
    path: '/brands/lx',
    type: 'brand',
    title: 'LX하우시스 데코타일·장판·벽지 정품 제품 목록 | 동경바닥재',
    description:
      'LX하우시스(구 LG하우시스) 프레스티지·에코노플러스 데코타일, 지아자연애·지아사랑애·소리잠·엑스컴포트 장판, LX 벽지 전 품목 비교.',
    h1: 'LX하우시스 (데코타일 · 장판 · 벽지)',
    lead: 'LX하우시스의 프리미엄 데코타일(프레스티지·에코노플러스), 두께별 주거 장판(1.8T~5.0T), 실크·합지 벽지를 한곳에서 비교하고 납품받으세요.',
    filter: { category: null, brand: 'LX' },
    materialsQuery: '/materials?brand=LX',
    features: [
      'LX 장판 전 두께(뉴청맥 1.8T · 은행목 2.0T · 지아자연애 2.2T · 지아사랑애 2.7T/3.2T · 소리잠 4.5T · 엑스컴포트 5.0T)',
      'LX 프레스티지(동조엠보 EIR 포함) 및 에코노플러스 데코타일 취급',
      'LX 지인 실크·합지 벽지 상품번호 검색 지원',
    ],
    specsTable: [
      { label: 'LX 데코타일', thickness: '3.0T / 5.0T', size: '450각 · 600각 · 우드', usage: '상업·오피스·고급 매장' },
      { label: 'LX 장판 (1.8T~5.0T)', thickness: '1.8T ~ 5.0T', size: '폭 1,830mm', usage: '아파트·주택·어린이/반려동물 가정' },
      { label: 'LX 벽지', thickness: '실크 / 합지', size: '표준 롤 단위', usage: '주거·상업 벽면 마감' },
    ],
    relatedGuides: ['vinyl-thickness', 'apartment-flooring', 'vinyl-vs-decotile'],
    relatedLinks: [
      { label: '장판 전체 보기', to: '/vinyl' },
      { label: '데코타일 전체 보기', to: '/decotile' },
      { label: '벽지 전체 보기', to: '/wallpaper' },
    ],
  },

  '/brands/jaeyoung': {
    path: '/brands/jaeyoung',
    type: 'brand',
    title: '재영 데코타일 에코·우드·사각 정품 제품 목록 | 동경바닥재',
    description:
      '재영(JAEYOUNG) 친환경 데코타일 사각·우드 전 품목 규격과 상품번호를 확인하고 도매 단가 및 납품 견적을 문의하세요.',
    h1: '재영 데코타일 (JAEYOUNG)',
    lead: '합리적인 가격대와 안정적인 품질로 상가·사무실·프랜차이즈 매장에서 널리 사용되는 재영 데코타일 전 품목을 확인하세요.',
    filter: { category: '데코타일', brand: '재영' },
    materialsQuery: '/materials?category=%EB%8D%B0%EC%BD%94%ED%83%80%EC%9D%BC&brand=%EC%9E%AC%EC%98%81',
    features: [
      '상업·오피스·매장 현장에 최적화된 실속형 친환경 LVT 데코타일',
      '사각 스톤/콘크리트 및 내추럴 우드 패턴 폭넓게 구성',
      '공식 샘플북 열람 및 상품번호 빠른 검색 지원',
    ],
    specsTable: [
      { label: '재영 사각 타일', thickness: '3.0T', size: '450×450 / 600×600mm', usage: '상가·사무실·매장 바닥' },
      { label: '재영 우드 타일', thickness: '3.0T', size: '184 × 950mm 등', usage: '카페·학원·주거 리모델링' },
    ],
    relatedGuides: ['decotile-price', 'commercial-flooring', 'decotile-sizes'],
    relatedLinks: [
      { label: '데코타일 전체 보기', to: '/decotile' },
      { label: '샘플북 보기', to: '/samplebooks' },
    ],
  },

  '/brands/nox': {
    path: '/brands/nox',
    type: 'brand',
    title: '녹수 데코타일 프라임1500·에코홈2000·오키드3000 | 동경바닥재',
    description:
      '글로벌 LVT 전문기업 녹수(NOX)의 프라임1500, 에코홈2000, 오키드3000 데코타일 규격·EPT Shield 구조·시공 주의사항 확인.',
    h1: '녹수 데코타일 (프라임1500 · 에코홈2000 · 오키드3000)',
    lead: 'EPT™ Shield 표면 보호와 EMT™ Core 치수안정 다층 구조로 인정받는 녹수(NOX) LVT 전 시리즈를 라인업별로 비교하세요.',
    filter: { category: '데코타일', brand: '녹수' },
    materialsQuery: '/materials?category=%EB%8D%B0%EC%BD%94%ED%83%80%EC%9D%BC&brand=%EB%85%B9%EC%88%98',
    features: [
      '프라임 1500: 사무실·고급 주거까지 폭넓은 모던·뉴트로 컬렉션',
      '에코홈 2000: 유리섬유 치수안정보강층 적용으로 온돌난방 환경에 최적화',
      '오키드 3000: Big Slab(914.4각), Built-In-Grout, 동조엠보(EIR) 프리미엄 라인업',
    ],
    specsTable: [
      { label: '프라임 1500', thickness: '3.0T', size: '457.2각 / 우드', usage: '사무실·상업·주거 겸용' },
      { label: '에코홈 2000', thickness: '3.0T', size: '600각 / 우드', usage: '온돌난방 주거·리모델링' },
      { label: '오키드 3000', thickness: '3.0T', size: '457.2각 / 609.6각 / 914.4각', usage: '프리미엄 상업·쇼룸·고급 주거' },
    ],
    relatedGuides: ['decotile-sizes', 'office-decotile', 'wholesale-guide'],
    relatedLinks: [
      { label: '데코타일 전체 보기', to: '/decotile' },
      { label: 'KCC 데코타일 보기', to: '/brands/kcc' },
    ],
  },

  '/brands/hyundai': {
    path: '/brands/hyundai',
    type: 'brand',
    title: '현대L&C 데코타일·장판·러버타일 제품 목록 | 동경바닥재',
    description:
      '현대L&C 골드타일 세릭 데코타일, 참다움·더채움·아티움 장판, 러버타일 전 품목 규격 비교 및 납품 문의.',
    h1: '현대L&C (데코타일 · 장판 · 러버타일)',
    lead: '현대L&C의 데코타일, 두께별 장판, 체육관·병원·공용부용 러버타일 정품 자재를 규격별로 확인하세요.',
    filter: { category: null, brand: '현대' },
    materialsQuery: '/materials?brand=%ED%98%84%EB%8C%80',
    features: [
      '현대 골드타일 세릭 등 상업·사무실용 데코타일 다수 보유',
      '참다움(1.8T/2.0T)·더채움(2.2T)·아티움(2.7T/3.2T) 주거 장판 취급',
      '충격 흡수 및 미끄럼 방지가 우수한 러버타일 취급',
    ],
    specsTable: [
      { label: '현대 데코타일', thickness: '3.0T', size: '450각 / 600각 / 우드', usage: '상업·오피스·매장' },
      { label: '현대 장판', thickness: '1.8T ~ 3.2T', size: '폭 1,830mm', usage: '아파트·주택·임대 주거' },
      { label: '현대 러버타일', thickness: '고탄성 러버', size: '규격별 상이', usage: '헬스장·체육관·병원 복도' },
    ],
    relatedGuides: ['hospital-flooring', 'commercial-flooring'],
    relatedLinks: [
      { label: '데코타일 전체 보기', to: '/decotile' },
      { label: '장판 전체 보기', to: '/vinyl' },
    ],
  },

  '/brands/eagon': {
    path: '/brands/eagon',
    type: 'brand',
    title: '이건마루 강마루·천연마루·원목마루 제품 목록 | 동경바닥재',
    description:
      '이건마루 세라·세라플렉스·그린·그린스퀘어·포레스타·제나·라르고 전 라인업 규격 비교 및 납품·시공 견적 문의.',
    h1: '이건마루 (강마루 · 천연마루 · 원목마루)',
    lead: '최우수 SE0 친환경 내수 합판과 3D 엠보싱·고강도 HPM 기술이 적용된 이건마루 전 라인업을 규격별로 확인하세요.',
    filter: { category: '마루', brand: '이건' },
    materialsQuery: '/materials?category=%EB%A7%88%EB%A3%A8&brand=%EC%9D%B4%EA%B1%B4',
    features: [
      '강마루(세라·세라베이직·세라플렉스S), 프리미엄 강마루(그린·그린스퀘어)',
      '천연마루(포레스타·제나 내추럴), 원목마루(라르고 솔레) 전 라인업 취급',
      '친환경 최우수 SE0 등급 내수 합판으로 우수한 치수 안정성',
    ],
    specsTable: [
      { label: '세라 / 세라플렉스', thickness: '6.2T ~ 7.5T', size: '95~395 × 800~1,200mm', usage: '아파트·주거 리모델링' },
      { label: '그린 / 그린스퀘어', thickness: '10.5T', size: '165~597 × 597~2,430mm', usage: '프리미엄 주거·쇼룸' },
      { label: '포레스타 / 라르고', thickness: '10.5T ~ 14T', size: '165~240 × 1,200~2,200mm', usage: '고급 주택·넓은 거실' },
    ],
    relatedGuides: ['flooring-types', 'apartment-flooring'],
    relatedLinks: [
      { label: '동화마루 보기', to: '/brands/dongwha' },
      { label: '마루 전체 보기', to: '/wood-flooring' },
    ],
  },

  '/brands/dongwha': {
    path: '/brands/dongwha',
    type: 'brand',
    title: '동화마루 강마루·나투스진 제품 목록 | 동경바닥재',
    description:
      '동화자연마루 나투스진 등 인기 강마루 패턴·규격을 비교하고 자재 납품 및 전문 시공을 문의하세요.',
    h1: '동화마루 (동화자연마루)',
    lead: '국내 주거 리모델링에서 가장 인지도 높은 동화마루 강마루 컬렉션을 색상·규격별로 비교하고 견적을 받아보세요.',
    filter: { category: '마루', brand: '동화' },
    materialsQuery: '/materials?category=%EB%A7%88%EB%A3%A8&brand=%EB%8F%99%ED%99%94',
    features: [
      '나투스진 등 친환경 NAF 보드 기반 고강도 강마루 라인업',
      '내수성과 표면 강도가 우수해 아파트 전체 시공에 적합',
      '밝은 화이트·아이보리부터 내추럴 오크·월넛까지 다양한 우드톤',
    ],
    specsTable: [
      { label: '동화 강마루', thickness: '표준 강마루 규격', size: '라인업별 상이', usage: '아파트 거실·침실 전체 시공' },
    ],
    relatedGuides: ['flooring-types', 'apartment-flooring'],
    relatedLinks: [
      { label: '이건마루 보기', to: '/brands/eagon' },
      { label: '마루 전체 보기', to: '/wood-flooring' },
    ],
  },

  // ================= 시공 안내 페이지 =================
  '/installation/decotile': {
    path: '/installation/decotile',
    type: 'installation',
    title: '데코타일 시공 안내 · 시공 전 체크리스트 및 견적 | 동경바닥재',
    description:
      '사무실·상가·매장·학원·현관 데코타일 전문 시공 안내. 바닥 수분 함수율 4.5% 이하, 동일 LOT 확인, 50kg 롤러 압착 등 제조사 공식 시공 기준 준수.',
    h1: '데코타일 시공 안내 · 전문 시공업체 연계',
    lead: '자재 공급부터 숙련된 전문 시공팀 연계까지 한 번에 진행하세요. 제조사(KCC·동신·LX·녹수) 공식 시방 기준에 따라 하자 없는 데코타일 시공을 안내합니다.',
    filter: { category: '데코타일', brand: null },
    materialsQuery: '/materials?category=%EB%8D%B0%EC%BD%94%ED%83%80%EC%9D%BC',
    features: [
      '시공 전 동일 LOT 확인 및 바닥 수분 함수율(4.5% 이하)·평활도 사전 점검',
      '현장 조건(난방 여부·동절기·습도)에 맞는 수성/우레탄 전용 접착제 선정',
      '우븐·브러쉬 카펫 등 방향성 패턴 교차 시공 원칙 준수',
      '시공 직후 50kg 롤러 전면 압착으로 들뜸·틈 벌어짐 하자 예방',
    ],
    specsTable: [
      { label: '1단계: 현장 확인', thickness: '사전 점검', size: '평수·바탕면(몰탈/합판/기존바닥)·엘리베이터', usage: '철거/샌딩/수평몰탈 필요 여부 확인' },
      { label: '2단계: 자재 선정', thickness: '3.0T / 5.0T', size: '450각 · 600각 · 우드 + 5~10% 로스율', usage: '50평 이상 데코타일 무료배송' },
      { label: '3단계: 시공 진행', thickness: '표준 공법', size: '접착제 도포 → 오픈타임 → 타일 부착 → 롤러 압착', usage: '시공 후 24~48시간 양생 권장' },
    ],
    relatedGuides: ['decotile-price', 'entrance-decotile', 'diy-flooring', 'office-decotile'],
    relatedLinks: [
      { label: '데코타일 상품 보기', to: '/decotile' },
      { label: '실제 시공사례 보기', to: '/cases' },
      { label: '시공 견적 문의하기', to: '/estimate' },
    ],
  },

  '/installation/vinyl': {
    path: '/installation/vinyl',
    type: 'installation',
    title: '장판 시공 안내 · 아파트·주택 두께별 시공 및 견적 | 동경바닥재',
    description:
      '아파트·빌라·원룸 장판 시공 안내. 1.8T~5.0T 두께별 선택 기준, 기존 장판 철거, 짐 유무 및 걸레받이 마감 체크리스트와 전문 시공업체 연계.',
    h1: '장판 시공 안내 · 두께별 추천 및 시공 연계',
    lead: '1.8T 실속형부터 4.5T·5.0T 프리미엄 차음 장판까지, 현장 면적과 바닥 상태에 맞춘 정확한 자재 산출과 전문 장판 시공팀 연계를 제공합니다.',
    filter: { category: '장판', brand: null },
    materialsQuery: '/materials?category=%EC%9E%A5%ED%8C%90',
    features: [
      '공실·거주중(짐 이동)·기존 바닥 철거 여부에 따른 투명한 사전 견적 안내',
      '이음매 용착(심실링) 및 벽면 실리콘/걸레받이 깔끔한 마감 시공',
      '2.7T 이상 두꺼운 장판은 현장 재단·압착 숙련도가 중요하여 전문 시공 권장',
      '시공 완료 후 48시간 이내 난방 가동 자제 및 환기 관리 안내',
    ],
    specsTable: [
      { label: '원룸·임대 (1.8T~2.0T)', thickness: '1.8T / 2.0T', size: '가성비·빠른 시공', usage: '전월세·단기 거주 공간' },
      { label: '아파트 표준 (2.2T)', thickness: '2.2T', size: '내구성·가성비 균형', usage: '24평·32평 아파트 일반 시공' },
      { label: '고탄성·차음 (2.7T~5.0T)', thickness: '2.7T ~ 5.0T', size: '쿠션감·충격음 저감', usage: '영유아·반려동물·층간소음 대비' },
    ],
    relatedGuides: ['vinyl-thickness', 'apartment-flooring', 'vinyl-vs-decotile', 'diy-flooring'],
    relatedLinks: [
      { label: '장판 상품 보기', to: '/vinyl' },
      { label: 'LX 장판 보기', to: '/brands/lx' },
      { label: '시공 견적 문의하기', to: '/estimate' },
    ],
  },
};

export const SEO_LANDING_PATHS = Object.keys(SEO_LANDING_CONFIGS);
