/**
 * 동경바닥재 AI형 통합 자재 검색 엔진 (Material Search Engine)
 * - 색상 (베이지, 화이트, 그레이, 블랙, 브라운, 우드, 그린, 라임, 블루, 핑크 등)
 * - 질감·패턴 (콘크리트, 스톤, 테라조, 우드, 헤링본, 무광/유광, 패브릭, 솔리드 등)
 * - 분위기·공간·용도 (따뜻한 분위기, 모던한, 카페, 사무실, 헬스장, 거실, 상업용 등)
 * - 자연어 복합 검색 파싱 및 다중 의도(Multi-intent) 가중치 점수 계산
 * - 기존 상품코드, 상품명, 브랜드, 라인업 검색 100% 완전 보존
 */

import { metadataByCode, metadataById } from "../data/productSearchMetadata.generated.js";

// 1. 브랜드 정규화 및 별칭 사전 (완전 보존)
export const BRAND_DICTIONARY = {
  LX: {
    canonical: "LX",
    displayName: "LX하우시스",
    aliases: ["lx", "lx하우시스", "lxhauzys", "lg", "lg하우시스", "엘지", "엘지하우시스", "엘엑스", "엘엑스하우시스"],
    categories: ["벽지", "장판", "데코타일"]
  },
  KCC: {
    canonical: "KCC",
    displayName: "KCC글라스",
    aliases: ["kcc", "kcc글라스", "케이씨씨", "케이씨씨글라스", "kcc바닥재"],
    categories: ["데코타일", "장판"]
  },
  동신: {
    canonical: "동신",
    displayName: "동신포리마",
    aliases: ["동신", "동신포리마", "dongshin"],
    categories: ["데코타일"]
  },
  현대: {
    canonical: "현대",
    displayName: "현대L&C",
    aliases: ["현대", "현대l&c", "현대엘앤씨", "현대벽지", "hyundai"],
    categories: ["데코타일", "장판", "벽지"]
  },
  아이바닥: {
    canonical: "아이바닥",
    displayName: "아이바닥",
    aliases: ["아이바닥", "i-badak", "ibadak"],
    categories: ["러버타일"]
  },
  이건마루: {
    canonical: "이건마루",
    displayName: "이건마루",
    aliases: ["이건", "이건마루", "eagon"],
    categories: ["마루"]
  },
  동화: {
    canonical: "동화",
    displayName: "동화자연마루",
    aliases: ["동화", "동화마루", "동화자연마루", "dongwha"],
    categories: ["마루"]
  },
  구정: {
    canonical: "구정",
    displayName: "구정마루",
    aliases: ["구정", "구정마루", "kujung"],
    categories: ["마루"]
  },
  한솔홈데코: {
    canonical: "한솔홈데코",
    displayName: "한솔홈데코",
    aliases: ["한솔", "한솔홈데코", "한솔마루", "hansol"],
    categories: ["마루"]
  },
  개나리: {
    canonical: "개나리",
    displayName: "개나리벽지",
    aliases: ["개나리", "개나리벽지", "gaenari"],
    categories: ["벽지"]
  },
  서울: {
    canonical: "서울",
    displayName: "서울벽지",
    aliases: ["서울", "서울벽지", "seoul"],
    categories: ["벽지"]
  },
  제일: {
    canonical: "제일",
    displayName: "제일벽지",
    aliases: ["제일", "제일벽지", "jeil"],
    categories: ["벽지"]
  },
  신한: {
    canonical: "신한",
    displayName: "신한벽지",
    aliases: ["신한", "신한벽지", "shinhan"],
    categories: ["벽지"]
  },
  디아이디: {
    canonical: "디아이디",
    displayName: "DID벽지",
    aliases: ["did", "디아이디", "디디"],
    categories: ["벽지"]
  },
  녹수: {
    canonical: "녹수",
    displayName: "녹수",
    aliases: ["녹수", "noksu"],
    categories: ["데코타일"]
  },
  대진: {
    canonical: "대진",
    displayName: "대진",
    aliases: ["대진", "daejin"],
    categories: ["데코타일"]
  },
  유성: {
    canonical: "유성",
    displayName: "유성",
    aliases: ["유성", "yousung", "youseong", "우성"],
    categories: ["데코타일", "디럭스타일"]
  },
  재영: {
    canonical: "재영",
    displayName: "재영",
    aliases: ["재영", "jaeyoung"],
    categories: ["데코타일"]
  },
  어반: {
    canonical: "어반",
    displayName: "어반",
    aliases: ["어반", "urban"],
    categories: ["카페트타일"]
  },
  스완: {
    canonical: "스완",
    displayName: "스완카페트",
    aliases: ["스완", "swan", "스완카페트"],
    categories: ["카페트타일"]
  },
  코오롱: {
    canonical: "코오롱",
    displayName: "코오롱",
    aliases: ["코오롱", "kolon"],
    categories: ["카페트타일"]
  }
};

// 2. 색상 온톨로지 사전 (요구사항 2-A)
export const COLOR_TAXONOMY = {
  베이지: {
    canonical: '베이지',
    exact: ['베이지', 'beige'],
    related: ['아이보리', '크림', '샌드', '웜베이지', '미색', '오트밀', '바닐라', '라떼', '비스크', '토프'],
    tone: '웜톤',
    brightness: '밝음'
  },
  화이트: {
    canonical: '화이트',
    exact: ['화이트', 'white', '흰색', '백색'],
    related: ['오프화이트', '밀크화이트', '순백', '스노우화이트', '올화이트', '크리스탈', '블랑', '비앙코'],
    tone: '뉴트럴',
    brightness: '밝음'
  },
  그레이: {
    canonical: '그레이',
    exact: ['그레이', 'gray', 'grey', '회색'],
    related: ['라이트그레이', '다크그레이', '애쉬', '쿨그레이', '웜그레이', '차콜', '스톤그레이', '시멘트그레이', '어반그레이', '실버', '텐더그레이'],
    tone: '쿨톤',
    brightness: '중간'
  },
  블랙: {
    canonical: '블랙',
    exact: ['블랙', 'black', '검정'],
    related: ['차콜', '다크블랙', '딥블랙', '매트블랙', '흑색', '미드나잇', '오닉스'],
    tone: '다크',
    brightness: '어두움'
  },
  브라운: {
    canonical: '브라운',
    exact: ['브라운', 'brown', '갈색'],
    related: ['초코', '월넛', '모카', '다크브라운', '체스넛', '마호가니', '커피', '시나몬', '카멜'],
    tone: '웜톤',
    brightness: '어두움'
  },
  우드: {
    canonical: '우드',
    exact: ['우드', 'wood', '나무', '원목'],
    related: ['오크', '화이트오크', '내추럴오크', '티크', '나뭇결', '메이플', '비치', '체리', '아카시아', '엘름', '우드패턴', '쪽마루'],
    tone: '내추럴',
    brightness: '중간'
  },
  그린: {
    canonical: '그린',
    exact: ['그린', 'green', '녹색', '초록'],
    related: ['올리브', '세이지', '민트', '포레스트', '카키', '에메랄드', '세이지그린'],
    tone: '내추럴',
    brightness: '중간'
  },
  라임: {
    canonical: '라임',
    exact: ['라임', 'lime'],
    related: ['라임그린', '연두', '라이트그린', '옐로우그린'],
    tone: '소프트',
    brightness: '밝음'
  },
  블루: {
    canonical: '블루',
    exact: ['블루', 'blue', '파랑'],
    related: ['네이비', '스카이블루', '딥블루', '인디고', '오션', '청색', '소프트블루'],
    tone: '쿨톤',
    brightness: '중간'
  },
  핑크: {
    canonical: '핑크',
    exact: ['핑크', 'pink', '분홍'],
    related: ['로즈', '연핑크', '베이비핑크', '코랄', '피치', '살구', '인디핑크'],
    tone: '웜톤',
    brightness: '밝음'
  },
  옐로우: {
    canonical: '옐로우',
    exact: ['옐로우', 'yellow', '노랑'],
    related: ['머스타드', '레몬', '골드', '버터'],
    tone: '웜톤',
    brightness: '밝음'
  }
};

// 3. 질감 및 패턴 사전 (요구사항 2-B)
export const PATTERN_TAXONOMY = {
  콘크리트: {
    canonical: '콘크리트',
    keywords: ['콘크리트', '시멘트', '노출콘크리트', '몰탈', '레진', '포틀랜드', 'concrete', 'cement']
  },
  '스톤/대리석': {
    canonical: '스톤/대리석',
    keywords: ['스톤', '돌', '석재', '대리석', '마블', '슬레이트', '트래버틴', '화강암', '쿼츠', '화산석', '그라니트', '그래니트', 'stone', 'marble']
  },
  테라조: {
    canonical: '테라조',
    keywords: ['테라조', '칩패턴', '칩', '그란데 테라조', '그란데테라조', '도트스톤', '테라조타일', 'terrazzo']
  },
  우드: {
    canonical: '우드',
    keywords: ['우드', '나뭇결', '원목', '오크', '나무', '플랭크', '쪽마루', '판재', 'wood']
  },
  헤링본: {
    canonical: '헤링본',
    keywords: ['헤링본', '체크', '기하학', '쉐브론', '지그재그', 'herringbone']
  },
  패브릭: {
    canonical: '패브릭',
    keywords: ['패브릭', '직물', '린넨', '위빙', '캔버스', '카페트', '카펫질감', '우븐', '카펫', 'fabric', 'carpet']
  },
  '솔리드/무지': {
    canonical: '솔리드/무지',
    keywords: ['솔리드', '단색', '무지', '플레인', '페인트', 'solid']
  },
  빈티지: {
    canonical: '빈티지',
    keywords: ['빈티지', '러스틱', '내추럴', '앤틱', '에이징', '고재', 'vintage', 'rustic']
  }
};

// 4. 표면 마감 사전
export const FINISH_TAXONOMY = {
  무광: {
    canonical: '무광',
    keywords: ['무광', '매트', '소프트매트', '자연광', 'matte']
  },
  유광: {
    canonical: '유광',
    keywords: ['유광', '고광택', '하이글로시', '광택', 'glossy', 'gloss']
  }
};

// 5. 분위기 및 스타일 사전 (요구사항 2-C)
export const STYLE_TAXONOMY = {
  '따뜻한 분위기': ['따뜻한 분위기', '따뜻한', '아늑한', '포근한', '편안한', '온화한', '따스한', '따뜻함'],
  '차가운 분위기': ['차가운 분위기', '차가운', '시크한', '도시적인', '쿨', '도회적', '차가움'],
  '모던한': ['모던한', '모던', '현대적인', '세련된', '심플한'],
  '미니멀한': ['미니멀한', '미니멀', '간결한', '깔끔한', '단정한'],
  '내추럴한': ['내추럴한', '내추럴', '자연스러운', '자연친화', '원목느낌', '자연'],
  '고급스러운': ['고급스러운', '고급', '프리미엄', '호텔', '럭셔리', '중후한'],
  '밝고 화사한': ['밝고 화사한', '밝은', '화사한', '산뜻한', '환한', '쾌적한'],
  '차분한': ['차분한', '정돈된', '안정감', '묵직한', '차분함']
};

// 6. 공간 및 용도 사전 (요구사항 2-C)
export const SPACE_TAXONOMY = {
  사무실: ['사무실', '사무실 바닥', '사무실바닥', '오피스', '업무시설', '회의실', '상업공간', '사무실용', 'office'],
  카페: ['카페', '카페 인테리어', '카페인테리어', '카페 바닥', '카페바닥', '매장', '식당', '상가', '쇼룸', '상업용 바닥재', '상업용바닥재', 'cafe'],
  거실: ['거실', '거실 바닥', '거실바닥', '주거용', '아파트', '빌라', '침실', '가정용', '방바닥'],
  헬스장: ['헬스장', '헬스장 바닥', '헬스장바닥', '피트니스', '체육관', '스포츠', '체육시설'],
  '학원/교육시설': ['학원', '학원 바닥', '학원바닥', '어린이집', '유치원', '학교', '강의실', '차음바닥'],
  '병원/의료시설': ['병원', '병원 바닥', '병원바닥', '의원', '클리닉', '요양원', '의료시설']
};

// 7. 인기 추천 검색어 (요구사항 7-2)
export const POPULAR_KEYWORDS = [
  "베이지",
  "콘크리트",
  "밝은 우드",
  "그레이 600각",
  "따뜻한 분위기",
  "카페 바닥재",
  "디아망",
  "센스타일"
];

// 8. 텍스트 및 코드 정규화 유틸리티
export function normalizeSearchText(text = "") {
  return String(text || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\-_.,/·()[\]]+/g, "")
    .trim();
}

export function normalizeProductCode(code = "") {
  return String(code || "")
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .trim();
}

export function tokenizeQuery(query = "") {
  return String(query || "")
    .normalize("NFKC")
    .toLowerCase()
    .split(/[\s,·/+]+/)
    .map(t => t.replace(/^[("'[]+|[)"'\]]+$/g, "").trim())
    .filter(Boolean);
}

// 9. 라인업 데이터베이스 (동신, KCC, LX 등 기존 라인업 완전 보존)
export const LINEUP_DATABASE = [
  {
    lineup: "트랜디",
    brand: "KCC",
    category: "데코타일",
    aliases: ["트랜디", "트렌디", "센스타일 트랜디", "센스타일트랜디", "trendy"],
    dbKeywords: ["트랜디", "트렌디", "TS", "TW"],
    description: "KCC 센스타일 트랜디 450각/600각/우드 타일"
  },
  {
    lineup: "프로",
    brand: "KCC",
    category: "데코타일",
    aliases: ["프로", "센스타일 프로", "센스타일프로", "pro"],
    dbKeywords: ["프로", "센스타일 프로", "GW", "GS", "30082P", "30102P"],
    description: "KCC 센스타일 프로 프리미엄 데코타일"
  },
  {
    lineup: "센스레이",
    brand: "KCC",
    category: "데코타일",
    aliases: ["센스레이", "센스 레이", "senselay"],
    dbKeywords: ["센스레이", "센스 레이", "B01", "B02"],
    description: "KCC 친환경 프리미엄 데코타일"
  },
  {
    lineup: "디아망",
    brand: "LX",
    category: "벽지",
    aliases: ["디아망", "diamant", "lx 디아망", "디아망포티스"],
    dbKeywords: ["디아망", "DIAMANT", "PR0"],
    description: "LX하우시스 최고급 프리미엄 딥엠보 실크벽지"
  },
  {
    lineup: "베스띠",
    brand: "LX",
    category: "벽지",
    aliases: ["베스띠", "베스트", "besti", "lx 베스띠"],
    dbKeywords: ["베스띠", "베스트", "BESTI", "82"],
    description: "LX하우시스 친환경 대표 실크벽지"
  },
  {
    lineup: "테라피",
    brand: "LX",
    category: "벽지",
    aliases: ["테라피", "therapy", "lx 테라피"],
    dbKeywords: ["테라피", "THERAPY", "70", "8195"],
    description: "LX하우시스 모던 미니멀 실크벽지"
  },
  {
    lineup: "아트타일",
    brand: "동신",
    category: "데코타일",
    aliases: ["아트타일", "art tile", "arttile", "동신 아트타일"],
    dbKeywords: ["아트타일", "AB", "AS"],
    description: "동신포리마 대표 상업용 데코타일"
  },
  {
    lineup: "아트에코차음",
    brand: "동신",
    category: "데코타일",
    aliases: ["아트에코차음", "동신 아트에코차음", "에코차음", "동신 에코차음", "차음타일", "에코 차음"],
    dbKeywords: ["아트에코차음", "에코차음", "차음", "CH57", "CH63", "6202"],
    description: "동신포리마 5.0T 소음저감 데코타일"
  },
  {
    lineup: "아트 OA타일",
    brand: "동신",
    category: "데코타일",
    aliases: ["oa타일", "oa", "동신 oa타일", "동신 oa", "아트 oa"],
    dbKeywords: ["OA", "아트 OA"],
    description: "동신포리마 5.0T 프리미엄 오피스 타일"
  },
  {
    lineup: "에코노플러스",
    brand: "LX",
    category: "데코타일",
    aliases: ["에코노플러스", "에코노 플러스", "에코노", "econo plus", "econoplus", "econo", "lx 에코노플러스", "lx에코노플러스"],
    dbKeywords: ["에코노플러스", "에코노 플러스", "ECONO PLUS", "DET", "DEW"],
    description: "LX하우시스 에코노플러스 3T 프리미엄 데코타일"
  },
  {
    lineup: "프레스티지",
    brand: "LX",
    category: "데코타일",
    aliases: ["프레스티지", "프레스티지 5t", "프레스티지5t", "prestg", "prestige", "lx 프레스티지", "lx프레스티지", "프리미엄 5t"],
    dbKeywords: ["프레스티지", "PRESTG", "PRESTIGE", "PTT", "PTW"],
    description: "LX하우시스 프레스티지 5T (PRESTG) 프리미엄 LVT 데코타일"
  },
  {
    lineup: "하우스스타일",
    brand: "LX",
    category: "데코타일",
    aliases: ["하우스스타일", "하우스 스타일", "하우스스타일 3t", "house style", "housestyle", "lx 하우스스타일", "lx하우스스타일", "하우스 타일", "하우스풀"],
    dbKeywords: ["하우스스타일", "HOUSE STYLE", "ZOT", "ZOW"],
    description: "LX하우시스 하우스스타일 3T (House Style) 주거·상업 온돌 적합 LVT 데코타일"
  },
  {
    lineup: "보타닉",
    brand: "LX",
    category: "데코타일",
    aliases: ["보타닉", "보타닉 3t", "보타닉3t", "botanic", "lx 보타닉", "lx보타닉", "보타닉 데코타일"],
    dbKeywords: ["보타닉", "BOTANIC", "DBT", "DBW"],
    description: "LX하우시스 보타닉 3T (BOTANIC) 상업공간 표준 LVT 데코타일"
  },
  {
    lineup: "에디톤",
    brand: "LX",
    category: "데코타일",
    aliases: ["에디톤", "에디톤 스톤", "에디톤스톤", "editone", "editone stone", "lx 에디톤", "lx에디톤", "에디톤 5t", "에디톤5t"],
    dbKeywords: ["에디톤", "EDITONE", "EDT"],
    description: "LX하우시스 에디톤 스톤 5T (EDITONE STONE) NSC 프리미엄 대형 스톤 바닥재"
  }
];

// Search terms represent required conditions. Aliases for catalogue names stay separate
// from the broader color and pattern taxonomies used for browsing.
const namedPatterns = [
  ["비앙코", "비안코", "bianco"],
  ["라임오크", "라임 오크", "lime oak"]
];

const categoryAliases = {
  데코타일: ["데코타일", "데코 타일", "데코", "LVT", "바닥타일", "타일바닥재", "타일"],
  장판: ["장판", "모노륨", "륨", "시트바닥재", "륨바닥재"],
  마루: ["마루"],
  벽지: ["벽지", "도배지"],
  카페트타일: ["카페트타일", "카페트 타일", "카페트", "카펫", "카펫타일", "타일카페트", "카페트바닥재"],
  러버타일: ["러버타일", "고무타일", "헬스장타일"],
  디럭스타일: ["디럭스타일", "디럭스 타일"],
  부자재: ["부자재", "부자재류"]
};

const brandByAlias = new Map();
const intentByAlias = new Map();
function registerIntent(type, value, aliases, details = {}) {
  const term = { type, value, aliases, ...details };
  for (const alias of aliases) {
    const key = normalizeSearchText(alias);
    if (!intentByAlias.has(key)) intentByAlias.set(key, term);
  }
}

for (const brand of Object.values(BRAND_DICTIONARY)) {
  const aliases = [...new Set([brand.canonical, brand.displayName, ...brand.aliases])];
  registerIntent("brand", brand.canonical, aliases);
  for (const alias of aliases) brandByAlias.set(normalizeSearchText(alias), brand.canonical);
}
registerIntent("category", "카페트타일", ["카페트타일", "카펫타일", "타일카페트"], { tileOnly: true });
for (const [category, aliases] of Object.entries(categoryAliases)) {
  registerIntent("category", category, aliases);
}
for (const [name, category, aliases] of [
  ["강마루", "마루", ["강마루"]],
  ["원목마루", "마루", ["원목마루", "천연마루"]],
  ["강화마루", "마루", ["강화마루"]],
  ["실크벽지", "벽지", ["실크", "실크벽지"]],
  ["합지벽지", "벽지", ["합지", "합지벽지"]],
  ["방염벽지", "벽지", ["방염", "방염벽지"]],
  ["롤카페트", "카페트타일", ["롤카페트", "롤카펫"]]
]) {
  registerIntent("subtype", name, aliases, { category });
}
for (const item of LINEUP_DATABASE) {
  registerIntent("lineup", item.lineup, item.aliases, { lineup: item });
}
for (const aliases of namedPatterns) {
  registerIntent("named", aliases[0], aliases);
}

const broadPatternAliases = {
  콘크리트: ["콘크리트", "시멘트", "노출콘크리트", "concrete", "cement"],
  "스톤/대리석": ["스톤", "돌", "석재", "대리석", "마블", "stone", "marble"],
  테라조: ["테라조", "테라조타일", "terrazzo"],
  우드: ["우드", "나뭇결", "원목", "나무", "wood"],
  헤링본: ["헤링본", "herringbone"],
  패브릭: ["패브릭", "직물", "fabric"],
  "솔리드/무지": ["솔리드", "단색", "무지", "solid"],
  빈티지: ["빈티지", "러스틱", "vintage", "rustic"]
};
for (const [color, family] of Object.entries(COLOR_TAXONOMY)) {
  const aliases = [...family.exact, `${color}색`];
  if (color === "라임") aliases.push(...family.related);
  registerIntent("color", color, aliases, { candidates: [...family.exact, ...family.related] });
}
for (const [pattern, aliases] of Object.entries(broadPatternAliases)) {
  registerIntent("pattern", pattern, aliases);
}
for (const [finish, { keywords }] of Object.entries(FINISH_TAXONOMY)) {
  registerIntent("finish", finish, keywords);
}
for (const [space, aliases] of Object.entries(SPACE_TAXONOMY)) {
  registerIntent("space", space, aliases);
}
for (const [style, aliases] of Object.entries(STYLE_TAXONOMY)) {
  registerIntent("style", style, aliases);
}
const fillerWords = new Set([
  "자재", "바닥재", "제품", "상품", "추천", "추천해줘", "추천해주세요",
  "알려줘", "찾아줘", "검색", "검색해줘", "느낌", "느낌의", "톤", "패턴", "질감", "타입", "으로", "하고", "및", "의"
]);

export function getSearchBrandAliases(brand) {
  const canonical = brandByAlias.get(normalizeSearchText(brand));
  const info = BRAND_DICTIONARY[canonical];
  return info ? [...new Set([canonical, info.displayName, ...info.aliases])] : [brand];
}

export function matchesSearchBrand(brand, expected) {
  const actual = normalizeSearchText(brand);
  const target = normalizeSearchText(expected);
  return actual === target || (brandByAlias.has(target) && brandByAlias.get(actual) === brandByAlias.get(target));
}

function parseSize(text) {
  if (/^600(?:각|[x×]600(?:mm)?)$/i.test(text)) return "600각";
  if (/^(?:450|457(?:\.2)?)(?:각|[x×](?:450|457(?:\.2)?)(?:mm)?)$/i.test(text)) return "450각";
  return null;
}

function parseThickness(text, allowBare = false) {
  const number = text.match(allowBare ? /^\s*(\d+\.\d+)\s*$/ : /^\s*(\d+(?:\.\d+)?)\s*(?:t|mm|㎜)\s*$/i)?.[1];
  return number ? Number(number) : null;
}

function isCodeToken(text) {
  return /^[a-z0-9][a-z0-9_.-]*$/i.test(text) && /\d/.test(text) && normalizeProductCode(text).length >= 2;
}

export function parseSearchQuery(query) {
  const raw = String(query ?? "").normalize("NFKC").trim();
  const norm = normalizeSearchText(raw);
  const tokens = tokenizeQuery(raw);
  const terms = [];
  const bareThicknessAllowed = tokens.some(token => intentByAlias.get(token)?.value === "장판");

  for (let start = 0; start < tokens.length;) {
    let term;
    let end = Math.min(start + 5, tokens.length);
    for (; end > start; end--) {
      const phrase = tokens.slice(start, end).join(" ");
      const compact = phrase.replace(/\s/g, "");
      const size = parseSize(compact);
      const thickness = parseThickness(compact) ?? (bareThicknessAllowed ? parseThickness(compact, true) : null);
      term = intentByAlias.get(normalizeSearchText(phrase));
      if (term) break;
      if (size) {
        term = { type: "size", value: size };
        break;
      }
      if (thickness) {
        term = { type: "thickness", value: thickness };
        break;
      }
    }
    if (!term) {
      end = start + 1;
      const token = tokens[start];
      if (/^\d+(?:[\s_-]+\d+)*$/.test(raw) && isCodeToken(raw.replace(/\s/g, ""))) {
        term = { type: "code", value: normalizeProductCode(raw) };
        end = tokens.length;
      } else if (/^[a-z]{1,5}$/i.test(token) && /^\d{2,}[a-z]?$/i.test(tokens[end] || "")) {
        term = { type: "code", value: normalizeProductCode(token + tokens[end]) };
        end++;
      } else if (isCodeToken(token)) {
        term = { type: "code", value: normalizeProductCode(token) };
      } else if (!fillerWords.has(token) && /[\p{L}\p{N}]/u.test(token)) {
        term = { type: "text", value: normalizeSearchText(token), aliases: [token] };
      }
    }
    if (term && !terms.some(existing => existing.type === term.type && existing.value === term.value)) {
      terms.push(term);
    }
    start = end;
  }

  const detectedLineup = terms.find(term => term.type === "lineup")?.lineup;
  const detectedCategory = terms.find(term => term.type === "category")?.value
    ?? terms.find(term => term.category)?.category ?? detectedLineup?.category;
  return {
    raw, norm, tokens, terms,
    codeNorm: normalizeProductCode(raw),
    isCodeQuery: terms.some(term => term.type === "code"),
    detectedLineup,
    detectedCategory,
    detectedBrand: terms.find(term => term.type === "brand")?.value ?? detectedLineup?.brand,
    detectedThickness: terms.find(term => term.type === "thickness")?.value?.toFixed(1).concat("T")
  };
}

function scoreCode(code, query) {
  if (!code) return 0;
  if (code === query) return 15000;
  if (code.endsWith(query)) return 11500;
  if (code.startsWith(query)) return 10000;
  if (code.includes(query)) return 7000;
  return 0;
}

export function matchesSearchThickness(product, thickness) {
  const target = typeof thickness === "number" ? thickness : parseThickness(String(thickness));
  const values = [product.thickness, product.specs?.thickness].filter(value => value != null && value !== "");
  if (values.length) {
    return values.some(value => parseThickness(String(value)) === target
      || (/^\d+(?:\.\d+)?$/.test(String(value).trim()) && Number(value) === target));
  }
  return target != null && [product.name, product.line, product.description, ...(product.keywords || [])]
    .some(value => [...String(value || "").matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*(?:t|mm|㎜)(?![a-z0-9])/gi)]
      .some(match => Number(match[1]) === target));
}

function matchesSearchSize(product, metadata, size) {
  const sizes = [product.size_text, product.specs?.size, product.size].filter(Boolean);
  const dimensions = sizes.length ? sizes : [product.shape, product.spec_type, metadata?.spec_tag];
  return dimensions.some(value => {
    const compact = String(value || "").normalize("NFKC").toLowerCase().replace(/\s/g, "");
    if (parseSize(compact) === size) return true;
    const sides = compact.match(/(?<![\d.])(\d+(?:\.\d+)?)(?:mm)?[x×](\d+(?:\.\d+)?)/);
    return sides && (size === "600각"
      ? sides[1] === "600" && sides[2] === "600"
      : [sides[1], sides[2]].every(side => ["450", "457", "457.2"].includes(side)));
  });
}

export function scoreProduct(product, query, parsed = parseSearchQuery(query)) {
  if (!product || !parsed.terms.length) return 0;

  const code = normalizeProductCode(product.code || product.product_code);
  const brand = product.brand || product.brand_name || "";
  const category = product.category || product.category_name || "";
  const codeMetadata = metadataByCode.get(code);
  const meta = product.searchMetadata || metadataById.get(String(product.id).toLowerCase())
    || (codeMetadata?.category === category && matchesSearchBrand(brand, codeMetadata.brand) ? codeMetadata : null);

  const names = [
    product.name, product.product_name, product.productName, product.displayTitle, meta?.product_name,
    product.pattern_name, product.pattern, product.color_name
  ].filter(Boolean).map(normalizeSearchText);
  const lines = [product.line, product.series, product.collection, product.type, product.subCategory, meta?.line]
    .filter(Boolean).map(normalizeSearchText);
  const identifiers = [...names, ...lines, normalizeSearchText(product.slug || product.id)];
  const description = normalizeSearchText(product.description);
  const tagged = [...names, description, ...(product.keywords || []).map(normalizeSearchText)];
  const contains = (fields, aliases) => aliases.some(alias => {
    const key = normalizeSearchText(alias);
    return fields.some(field => field.includes(key));
  });

  let score = 0;
  for (const term of parsed.terms) {
    const { type, value, aliases, lineup } = term;
    let points = 0;
    if (type === "code") {
      points = scoreCode(code, value);
    } else if (type === "brand") {
      if (matchesSearchBrand(brand, value)) points = 2000;
    } else if (type === "category" || type === "subtype") {
      const rollCarpet = term.tileOnly && contains(identifiers, ["롤카페트", "롤카펫", "rollcarpet"]);
      if (category === (term.category || value) && !rollCarpet
        && (!term.category || contains([...identifiers, description], aliases))) {
        points = 1500;
      }
    } else if (type === "lineup") {
      if (category === lineup.category && matchesSearchBrand(brand, lineup.brand)) {
        const label = lineup.dbKeywords.filter(keyword => !/^[a-z0-9]+$/i.test(keyword) || keyword.length > 3);
        if (contains([...identifiers, description], [...aliases, ...label]) || lineup.dbKeywords.some(keyword => (
          /^[a-z0-9]+$/i.test(keyword) && code.startsWith(keyword.toUpperCase())
        ))) points = 5500;
      }
    } else if (type === "size") {
      if (matchesSearchSize(product, meta, value)) points = 2000;
    } else if (type === "thickness") {
      if (matchesSearchThickness(product, value)) points = 2500;
    } else if (type === "color") {
      const limeOak = value === "라임" && contains(identifiers, namedPatterns[1]);
      if (!limeOak) {
        if (product.searchMetadata?.color_family === value || contains(names, aliases)) {
          points = 3500;
        } else if (contains(tagged, term.candidates) || (value === "우드" && meta?.pattern_type === "우드")) {
          points = 1800;
        }
      }
    } else if (type === "pattern") {
      if (product.searchMetadata?.pattern_type === value || contains(tagged, aliases)
        || (value === "패브릭" && category === "카페트타일")) points = 3000;
    } else if (type === "finish") {
      if (product.searchMetadata?.finish === value || contains(tagged, aliases)
        || (value === "무광" && product.hasTrueMatte)) points = 1600;
    } else if (type === "space") {
      if (meta?.space_tags?.includes(value) || meta?.usage_tags?.includes(value) || contains([...names, description], aliases)) {
        points = 2000;
      }
    } else if (type === "style") {
      if (meta?.style_tags?.includes(value) || contains([...names, description], aliases)) points = 1800;
    } else if (contains(identifiers, aliases)) {
      points = contains(names, aliases) ? 4000 : 2000;
    }
    if (!points) return 0;
    score += points;
  }

  if (names.includes(parsed.norm)) return score + 8000;
  if (contains(names, [parsed.norm])) return score + 2500;
  return score;
}

// 12. 실시간 자동완성 및 추천 검색어 생성기
export function generateAutocompleteSuggestions(query) {
  const text = String(query || "").trim();
  if (!text) return [];

  const parsed = parseSearchQuery(text);
  const qNorm = parsed.norm;
  if (!qNorm || parsed.terms.some(term => term.type === "named")
    || (parsed.terms.every(term => term.type === "text")
      && namedPatterns.some(aliases => aliases.some(alias => normalizeSearchText(alias).startsWith(qNorm))))) return [];
  const suggestions = [];
  const seenTitles = new Set();

  const addSuggestion = (item) => {
    if (suggestions.length >= 8) return;
    if (!seenTitles.has(item.title)) {
      seenTitles.add(item.title);
      suggestions.push(item);
    }
  };

  // 1. 색상 + 질감 추천
  for (const conf of Object.values(COLOR_TAXONOMY)) {
    if (conf.canonical.includes(qNorm) || conf.exact.some(e => e.includes(qNorm))) {
      addSuggestion({
        type: "color",
        badge: "색상",
        title: `${conf.canonical} 바닥재`,
        subtitle: `${conf.related.slice(0, 3).join(", ")} 계열`,
        query: conf.canonical
      });
      addSuggestion({
        type: "color",
        badge: "색상+패턴",
        title: `${conf.canonical} 콘크리트`,
        subtitle: `${conf.canonical} 톤의 모던 콘크리트 질감`,
        query: `${conf.canonical} 콘크리트`
      });
    }
  }

  // 2. 질감 / 패턴 추천
  for (const conf of Object.values(PATTERN_TAXONOMY)) {
    if (conf.canonical.includes(qNorm) || conf.keywords.some(k => k.includes(qNorm))) {
      addSuggestion({
        type: "pattern",
        badge: "패턴/질감",
        title: `${conf.canonical} 데코타일`,
        subtitle: `${conf.canonical} 패턴의 바닥재 모아보기`,
        query: `${conf.canonical} 데코타일`
      });
    }
  }

  // 3. 라인업 매칭 추천 (기존 보존)
  for (const item of LINEUP_DATABASE) {
    const matchesLineup = item.aliases.some(a => {
      const aNorm = normalizeSearchText(a);
      return aNorm.includes(qNorm) || qNorm.includes(aNorm);
    });

    if (matchesLineup) {
      addSuggestion({
        type: "lineup",
        badge: "라인업",
        title: `${item.brand} ${item.lineup}`,
        subtitle: `${item.category} · ${item.description}`,
        query: `${item.brand} ${item.lineup}`,
        brand: item.brand,
        category: item.category
      });
    }
  }

  // 4. 공간/분위기 추천
  for (const [spName, keywords] of Object.entries(SPACE_TAXONOMY)) {
    if (spName.includes(qNorm) || keywords.some(k => k.includes(qNorm))) {
      addSuggestion({
        type: "space",
        badge: "공간/용도",
        title: `${spName} 바닥재`,
        subtitle: `${spName} 추천 바닥재 탐색`,
        query: `${spName} 바닥재`
      });
    }
  }

  // 5. 상품 번호/코드 쿼리 추천
  if (parsed.terms.length === 1 && parsed.terms[0].type === "code") {
    if (parsed.codeNorm === "6202") {
      addSuggestion({
        type: "product",
        badge: "제품번호",
        title: "6202 (에코차음)",
        subtitle: "동신포리마 아트에코차음 5.0T CH6202",
        query: "6202",
        code: "6202"
      });
    } else if (["30082", "30082P"].includes(parsed.codeNorm)) {
      addSuggestion({
        type: "product",
        badge: "제품번호",
        title: "30082P (그란데 테라조)",
        subtitle: "KCC 센스타일 프로 450각 30082P",
        query: "30082P",
        code: "30082P"
      });
    } else {
      addSuggestion({
        type: "product",
        badge: "제품코드",
        title: `${parsed.codeNorm} 제품코드 검색`,
        subtitle: "일치하는 자재 조회",
        query: parsed.codeNorm,
        code: parsed.codeNorm
      });
    }
  }

  return suggestions.slice(0, 8);
}
