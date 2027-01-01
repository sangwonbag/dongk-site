import { isImportedCatalogProduct, importedProductFacts } from './importedCatalog.mjs';

/**
 * 브랜드 및 두께 관련 유틸리티
 */

/**
 * 텍스트에서 두께 패턴(x.xT)을 추출합니다.
 * @param {string} text - 제목 또는 이름
 * @returns {string|null} - 추출된 두께 (예: "1.8T")
 */
export const JANGPAN_STANDARD_THICKNESSES = ["1.8T", "2.0T", "2.2T", "2.7T", "3.2T", "4.5T", "5.0T"];

/**
 * 긴 문장 형태의 자재 설명 텍스트인지 판별합니다.
 */
export function isSentenceDescription(str) {
  if (!str || typeof str !== 'string') return false;
  const s = str.trim();
  if (s.length > 25) return true;
  if (/[.?!]$/.test(s)) return true;
  if (/\.(?:\s|$)/.test(s)) return true;
  if (/(입니다|어울립니다|느낌입니다|패턴입니다|좋습니다|사용할|활용하기|연출하기|만듭니다|표현된|계열의|분위기의|공간에|바탕에|톤의|오크 패턴|스톤 패턴|마블패턴)/.test(s)) {
    return true;
  }
  return false;
}

export const FLOORING_THICKNESS_BY_BRAND = {
  all: ['1.8T', '2.0T', '2.2T', '2.7T', '3.2T', '4.5T', '5.0T'],
  LX: ['1.8T', '2.0T', '2.2T', '2.7T', '3.2T', '4.5T', '5.0T'],
  현대: ['1.8T', '2.0T', '2.2T', '2.7T', '3.2T', '5.0T'],
  KCC: ['1.8T', '2.0T', '2.2T', '2.7T', '3.2T', '4.5T', '5.0T'],
};

/**
 * 라인업별 표준 두께 매핑 (장판, 데코타일 등)
 */
export const STATIC_LINEUP_THICKNESS = {
  // 장판 - LX하우시스
  '뉴청맥': '1.8T',
  '은행목': '2.0T',
  '지아자연애': '2.2T',
  '지아사랑애': '2.7/3.2T',
  '지아소리잠': '4.5T',
  '엑스컴포트': '5.0T',

  // 장판 - KCC
  '그린': '1.8/2.0T',
  '숲 옥': '2.2T',
  '숲옥': '2.2T',
  '도담': '2.7/3.2T',
  '휴가온': '4.5/5.0T',

  // 장판 - 현대
  '참다움': '1.8/2.0T',
  '더채움': '2.2T',
  '아티움': '2.7/3.2T',

  // 데코타일 - LX
  '프레스티지': '5.0T',
  '에디톤': '5.0T',
  '에디톤 스톤': '5.0T',
  '보타닉': '3.0T',
  '에코노플러스': '3.0T',
  '하우스스타일': '3.0T',
  'LX하우스스타일': '3.0T',

  // 데코타일 - KCC
  '센스타일 트랜디 450각': '3.0T',
  '센스타일 트랜디 600각': '3.0T',
  '센스타일 트랜디 우드': '3.0T',
  '센스타일 프로 450각': '3.0T',
  '센스타일 프로 600각': '3.0T',
  '센스타일 프로 우드': '3.0T',
  '센스타일 프로 와이드 우드': '3.0T',
  '센스레이(내수)': '5.0T',
  '센스레이': '5.0T',
};

/**
 * 라인업의 두께 표기 문자열을 반환합니다.
 * @param {string} lineName - 라인업명 (예: '뉴청맥', '지아사랑애')
 * @param {string} [category] - 카테고리 (예: '장판')
 * @param {string} [brand] - 브랜드 (예: 'LX하우시스')
 * @param {Array} [list] - 상품 리스트 (동적 폴백용)
 * @returns {string} - 두께 표기 (예: '1.8T', '2.7/3.2T', 없으면 '')
 */
export function getLineupThickness(lineName, category, brand, list) {
  if (!lineName || lineName === 'all') return '';
  const cleanName = String(lineName).trim();
  
  // 이미 두께가 포함된 경우 중복 표기 방지
  if (/\(\d+(\.\d+)?T\)/i.test(cleanName) || /\d+(\.\d+)?T$/i.test(cleanName)) return '';

  if (STATIC_LINEUP_THICKNESS[cleanName]) {
    return STATIC_LINEUP_THICKNESS[cleanName];
  }

  // 동적 추출 폴백
  if (!list || !Array.isArray(list) || list.length === 0) return '';
  const set = new Set();
  const bUpper = (brand || '').toUpperCase();
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (!m) continue;
    if (category && category !== 'all' && m.category !== category) continue;
    if (bUpper && bUpper !== 'ALL') {
      const itemBrand = (m.brand || '').toUpperCase();
      if (!itemBrand.includes(bUpper) && !bUpper.includes(itemBrand)) continue;
    }
    const l = m.line || m.displayLine;
    if (l === cleanName) {
      const t = m.spec?.thickness || m.thickness;
      if (t) set.add(String(t).trim());
    }
  }
  if (set.size === 0) return '';
  const nums = [];
  let allNumeric = true;
  for (const val of set) {
    const match = val.match(/^(\d+(?:\.\d+)?)\s*T?$/i);
    if (match) {
      nums.push(parseFloat(match[1]));
    } else {
      allNumeric = false;
      break;
    }
  }
  if (allNumeric && nums.length > 0) {
    nums.sort((a, b) => a - b);
    const unique = Array.from(new Set(nums));
    if (unique.length === 1) {
      return (unique[0] % 1 === 0 ? unique[0].toFixed(1) : unique[0]) + 'T';
    }
    return unique.map(n => n % 1 === 0 ? n.toFixed(1) : n).join('/') + 'T';
  }
  return Array.from(set).join('/');
}

export const KCC_LINEUP_SLUG_MAP = {
  "trendy-450": "센스타일 트랜디 450각",
  "trendy-600": "센스타일 트랜디 600각",
  "trendy-wood": "센스타일 트랜디 우드",
  "pro-450": "센스타일 프로 450각",
  "pro-600": "센스타일 프로 600각",
  "pro-wood": "센스타일 프로 우드",
  "pro-wide-wood": "센스타일 프로 와이드 우드",
  "sensray": "센스레이(내수)"
};

export const KCC_LINEUP_NAME_TO_SLUG = {
  "센스타일 트랜디 450각": "trendy-450",
  "센스타일 트랜디 600각": "trendy-600",
  "센스타일 트랜디 우드": "trendy-wood",
  "센스타일 프로 450각": "pro-450",
  "센스타일 프로 600각": "pro-600",
  "센스타일 프로 우드": "pro-wood",
  "센스타일 프로 와이드 우드": "pro-wide-wood",
  "센스레이(내수)": "sensray"
};

export const KCC_DECOTILE_LINEUPS = [
  "센스타일 트랜디 450각",
  "센스타일 트랜디 600각",
  "센스타일 트랜디 우드",
  "센스타일 프로 450각",
  "센스타일 프로 600각",
  "센스타일 프로 우드",
  "센스타일 프로 와이드 우드",
  "센스레이(내수)"
];

export function resolveKccLineupName(raw) {
  if (!raw || raw === "all") return "all";
  const s = String(raw).trim();
  if (KCC_LINEUP_SLUG_MAP[s]) return KCC_LINEUP_SLUG_MAP[s];
  if (s === "센스레이" || s === "SenseRay" || s === "senseray") return "센스레이(내수)";
  if (s === "센스타일 트랜디" || s === "트랜디" || s === "트렌디" || s === "trendy") return "센스타일 트랜디 450각";
  if (s === "센스타일 프로" || s === "프로" || s === "pro") return "센스타일 프로 450각";
  return s;
}

export function resolveKccLineupSlug(name) {
  if (!name || name === "all") return null;
  return KCC_LINEUP_NAME_TO_SLUG[name] || name;
}

export function getKccLineupPriority(lineName) {
  const name = String(lineName || "").trim();
  switch (name) {
    // 1순위 — 센스타일 트랜디
    case "센스타일 트랜디 450각": return 10;
    case "센스타일 트랜디 600각": return 20;
    case "센스타일 트랜디 우드": return 30;
    // 2순위 — 센스타일 프로
    case "센스타일 프로 450각": return 110;
    case "센스타일 프로 600각": return 120;
    case "센스타일 프로 우드": return 130;
    case "센스타일 프로 와이드 우드":
    case "센스타일 프로 와이드우드": return 140;
    // 3순위 — 센스레이
    case "센스레이(내수)":
    case "센스레이": return 210;
    default:
      if (name.includes("트랜디") || name.includes("트렌디")) return 40;
      if (name.includes("프로")) return 150;
      if (name.includes("센스레이")) return 220;
      return 999;
  }
}

export function getKccProductLineupPriority(item) {
  if (!item) return 999;
  const lineup = getKccLineup(item);
  return getKccLineupPriority(lineup);
}

export const KCC_TRENDY_CATALOG_IMAGE = "/images/kcc-sensetile-trendy-catalog.webp";

export const KCC_TRENDY_SPECS = {
  "센스타일 트랜디 450각": {
    lineup: "센스타일 트랜디 450각",
    group: "450각",
    thickness: "3.0T",
    size: "457.2 × 457.2mm",
    pcsPerBox: "16매",
    areaPerBox: "3.31㎡",
    packing: "16매 (3.31㎡) / BOX",
    shapes: "사각타일 (석재 / 콘크리트 / 텍스타일)",
    catalogSection: "450 사각"
  },
  "센스타일 트랜디 600각": {
    lineup: "센스타일 트랜디 600각",
    group: "600각",
    thickness: "3.0T",
    size: "600 × 600mm",
    pcsPerBox: "9매",
    areaPerBox: "3.24㎡",
    packing: "9매 (3.24㎡) / BOX",
    shapes: "사각타일 (석재 / 콘크리트)",
    catalogSection: "600 사각"
  },
  "센스타일 트랜디 우드": {
    lineup: "센스타일 트랜디 우드",
    group: "우드",
    thickness: "3.0T",
    size: "184 × 950mm",
    pcsPerBox: "19매",
    areaPerBox: "3.32㎡",
    packing: "19매 (3.32㎡) / BOX",
    shapes: "우드 (일반 우드)",
    catalogSection: "우드"
  }
};

export function isKccDecotileProduct(item) {
  if (!item) return false;
  const brand = (item.brand || '').toUpperCase();
  const cat = item.category || '';
  return brand.includes('KCC') && cat === '데코타일';
}

export function isKccTrendyProduct(item) {
  if (!item) return false;
  const brand = (item.brand || '').toUpperCase();
  if (!brand.includes('KCC')) return false;
  const cat = item.category || '';
  if (cat && cat !== '데코타일') return false;
  const lineup = getKccLineup(item);
  return lineup === '센스타일 트랜디 450각' || lineup === '센스타일 트랜디 600각' || lineup === '센스타일 트랜디 우드';
}

export function getKccTrendyInfo(item) {
  if (!isKccTrendyProduct(item)) return null;
  const lineup = getKccLineup(item);
  const data = KCC_TRENDY_SPECS[lineup];
  if (!data) return null;
  return {
    ...data,
    lineupName: data.lineup,
    spec: {
      thickness: data.thickness,
      size: data.size,
      pcs_per_box: data.pcsPerBox,
      area: data.areaPerBox,
      packing: data.packing
    }
  };
}

export function getKccLineup(item) {
  if (!item) return "미분류";
  if (isImportedCatalogProduct(item)) return item.line || '';

  const code = String(item.code || item.product_code || item.productCode || "").trim();
  const name = String(item.name || item.product_name || item.productName || item.title || "").trim();
  const line = String(item.line || item.family || item.collection || "").trim();
  const desc = String(item.description || "").trim();
  const spec = String(item.spec || item.size_text || (item.specs && item.specs.size) || "").trim();
  const shape = String(item.shape || "").trim();

  // 1. 센스레이(내수)
  if (code.startsWith('B') || name.includes('센스레이') || line.includes('센스레이') || desc.includes('센스레이')) {
    return '센스레이(내수)';
  }

  // 2. 센스타일 트랜디
  if (code.startsWith('TW') || code.startsWith('TS') || name.includes('트랜디') || line.includes('트랜디') || desc.includes('트랜디')) {
    if (code.endsWith('M') || spec.includes('600') || shape.includes('600')) return '센스타일 트랜디 600각';
    if (code.endsWith('P') || spec.includes('457') || spec.includes('450') || shape.includes('450')) return '센스타일 트랜디 450각';
    if (code.endsWith('G') || spec.includes('184') || shape.includes('우드')) return '센스타일 트랜디 우드';
    if (code.startsWith('TW')) return '센스타일 트랜디 우드';
    return '센스타일 트랜디 450각';
  }

  // 3. 센스타일 프로
  if (code.startsWith('GW') || code.startsWith('GS') || /^\d{5}[PMCMGK]$/.test(code) || name.includes('프로') || line.includes('프로') || desc.includes('프로')) {
    if (code.endsWith('M') || spec.includes('600') || shape.includes('600')) return '센스타일 프로 600각';
    if (code.endsWith('P') || spec.includes('457') || spec.includes('450') || shape.includes('450')) return '센스타일 프로 450각';
    if (code.endsWith('W') || code.endsWith('K') || spec.includes('1219') || spec.includes('228')) return '센스타일 프로 와이드 우드';
    if (code.endsWith('G') || spec.includes('184') || shape.includes('우드')) return '센스타일 프로 우드';
    if (code.endsWith('W') || code.endsWith('K')) return '센스타일 프로 와이드 우드';
    if (code.endsWith('G')) return '센스타일 프로 우드';
    if (code.endsWith('M')) return '센스타일 프로 600각';
    if (code.endsWith('P')) return '센스타일 프로 450각';
  }

  if (code.endsWith('M') || spec.includes('600')) return '센스타일 프로 600각';
  if (code.endsWith('P') || spec.includes('457')) return '센스타일 프로 450각';
  if (code.endsWith('G') || spec.includes('184')) return '센스타일 프로 우드';
  if (code.endsWith('W') || code.endsWith('K') || spec.includes('1219')) return '센스타일 프로 와이드 우드';

  return '센스타일 프로 450각';
}

export const normalizeBrandName = (brandStr) => {
  if (!brandStr) return "기타";
  const b = String(brandStr).trim();
  const upper = b.toUpperCase();
  if (upper === "LX" || upper.includes("LX") || upper.includes("LG") || b.includes("엘지") || b.includes("엘엑스")) {
    return "LX";
  }
  if (b.includes("현대") || upper.includes("HYUNDAI")) {
    return "현대";
  }
  if (b.includes("KCC") || upper.includes("KCC")) {
    return "KCC";
  }
  if (b.includes("한솔")) return "한솔홈데코";
  if (b.includes("이건")) {
    return "이건마루";
  }
  return b;
};

export const getThicknessToken = (text) => {
    if (!text) return null;
    const match = text.match(/(?<![\d.])(1\.8|2\.0|2|2\.2|2\.7|3\.2|4\.5|5\.0|5)\s*T/i);
    if (!match) return null;
    const val = parseFloat(match[1]);
    return `${val.toFixed(1)}T`;
};

/**
 * 카테고리가 "장판"인 경우 "LX" + "두께" 형태의 브랜드명을 반환합니다.
 * @param {Object} item - 자재 또는 샘플북 객체
 * @returns {string} - 계산된 브랜드명
 */
export const getComputedBrand = (item) => {
    if (!item) return "기타";

    const originalBrand = (item.brand || "기타").trim();

    if (originalBrand.includes("한솔")) return "한솔홈데코";
    if (originalBrand.includes("이건")) {
        return "이건마루";
    }

    if (item.category === "장판") {
        // 장판인 경우 이름(title)이나 기존 thickness 필드에서 두께 추출
        const textToSearch = item.title || item.name || "";
        const thickness = getThicknessToken(textToSearch) || item.thickness || "";

        if (thickness) {
            const cleanThickness = thickness.replace(/[()]/g, ""); // 괄호 제거
            if (originalBrand.includes("현대") || originalBrand.includes("Hyundai")) {
                return `현대 ${cleanThickness}`;
            }
            if (originalBrand.includes("KCC")) {
                return `KCC ${cleanThickness}`;
            }
            return `LX ${cleanThickness}`;
        }
    }

    return originalBrand;
};

/**
 * 마루 카테고리 자재의 세부 분류(materialType)와 표시 라인(displayLine)을 표준화합니다.
 */
export function getMaterialTypeAndLine(m) {
  if (!m) return { materialType: "강마루", displayLine: "" };
  
  let materialType = m.subCategory || m.materialType || "";
  let displayLine = m.line || "";

  if (m.brand === "한솔" || m.brand === "한솔홈데코" || (m.brand && m.brand.includes("한솔"))) {
    materialType = "강마루";
    displayLine = m.group || (m.line ? (m.line.includes("스톤") ? "SB스톤 컬렉션" : m.line.includes("울트라") ? "울트라강" : "SB강") : "강마루");
  }
  if (m.brand === "이건") {
    if (m.series) materialType = m.series;
  }

  // Parse based on underscores (e.g. 강마루_구정강)
  if (displayLine && displayLine.includes('_')) {
    const parts = displayLine.split('_').map(p => p.trim());
    if (["강마루", "원목마루", "천연마루", "타일마루", "강화마루"].includes(parts[0])) {
      materialType = (parts[0] === "타일마루" && (m.brand === "구정" || (m.brand && m.brand.includes("구정")))) ? "강마루" : parts[0];
      
      if (parts.length > 1) {
        let linePart = parts.slice(1).join(' ');
        
        // Clean/normalize displayLine based on requested rules
        const cleanLower = linePart.toLowerCase().replace(/\s+/g, '');
        if (cleanLower === '듀오텍스쳐duotexture') {
          displayLine = '듀오텍스쳐';
        } else if (cleanLower === '듀오텍스쳐duotexturemax') {
          displayLine = '듀오텍스쳐맥스';
        } else if (cleanLower === '클릭스톤') {
          displayLine = '클릭스톤';
        } else if (cleanLower === '클릭그란데') {
          displayLine = '클릭그란데';
        } else if (cleanLower === '클릭') {
          displayLine = '클릭';
        } else if (cleanLower === '그란데') {
          displayLine = '그란데';
        } else if (cleanLower === '진오리진') {
          displayLine = '진오리진';
        } else if (cleanLower === '진테라') {
          displayLine = '진테라';
        } else {
          // Remove English suffix and clean up
          displayLine = linePart.replace(/_[a-zA-Z\s]+$/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
        }
      }
    }
  }

  // Additional custom normalization for Dongwha lines
  if (m.brand === "동화" || (m.brand && m.brand.includes("동화"))) {
    const rawText = `${displayLine} ${m.line || ''} ${m.description || ''} ${m.slug || ''}`.toLowerCase().replace(/[\s_·]/g, '');
    if (rawText.includes('듀오텍스쳐맥스') || rawText.includes('duotexturemax') || rawText.includes('듀오텍스쳐에스')) {
      materialType = "강마루";
      displayLine = '듀오텍스쳐맥스';
    } else if (rawText.includes('듀오텍스쳐') || rawText.includes('duotexture') || rawText.includes('kangtexture') || rawText.includes('듀오마스틱')) {
      materialType = "강마루";
      displayLine = '듀오텍스쳐';
    } else if (rawText.includes('듀오스퀘어')) {
      materialType = "강마루";
      displayLine = '듀오스퀘어';
    } else if (rawText.includes('진그란데')) {
      materialType = "강마루";
      displayLine = '진그란데';
    } else if (rawText.includes('진오리진') || rawText.includes('진오리지널')) {
      materialType = "강마루";
      displayLine = '진오리진';
    } else if (rawText.includes('진테라맥스') || rawText.includes('진테라진테라맥스') || rawText.includes('진테라진와이드빅스')) {
      materialType = "강마루";
      displayLine = '진테라 맥스';
    } else if (rawText.includes('진테라')) {
      materialType = "강마루";
      displayLine = '진테라';
    } else if (rawText.includes('클릭스톤') || rawText.includes('플리츠톤')) {
      materialType = "강화마루";
      displayLine = '클릭스톤';
    } else if (rawText.includes('클릭s') || rawText.includes('클릭-s') || rawText.includes('울트라-s') || rawText.includes('울트라스')) {
      materialType = "강화마루";
      displayLine = '클릭-s';
    } else if (rawText.includes('크로젠') || rawText.includes('스탠다드')) {
      materialType = "강화마루";
      displayLine = '크로젠';
    } else if (rawText.includes('클릭') || rawText.includes('울트라')) {
      materialType = "강화마루";
      displayLine = '클릭';
    }
  }

  if (!materialType && m.category === "마루") {
    materialType = "강마루";
  }

  displayLine = displayLine.replace(/_/g, ' ').trim();

  return { materialType, displayLine };
}

/**
 * 장판 카테고리 자재의 두께를 추출하고 표준 포맷(예: 1.8T, 2.0T, 2.2T, 2.7T, 3.2T, 4.5T, 5.0T)으로 규격화합니다.
 * @param {Object} item - 자재 객체
 * @returns {string} - 규격화된 두께 (예: "2.2T", "2.0T", "두께 정보 없음")
 */
export const getNormalizedThickness = (item) => {
  if (!item || item.category !== "장판") return "두께 정보 없음";

  const tField = String(item.thickness || item.specs?.thickness || "").trim();
  const sField = String(item.spec || item.specs?.size || item.size_text || "").trim();
  const nameField = String(item.name || item.productName || "").trim();
  const codeField = String(item.code || item.product_code || "").trim();
  const lineField = String(item.line || item.description || "").trim();

  // 1. Direct check on thickness field if available
  if (tField) {
    const tClean = tField.replace(/\s+/g, "").toUpperCase();
    if (/^1\.8(T|MM)?$/i.test(tClean)) return "1.8T";
    if (/^(2|2\.0)(T|MM)?$/i.test(tClean)) return "2.0T";
    if (/^2\.2(T|MM)?$/i.test(tClean)) return "2.2T";
    if (/^2\.7(T|MM)?$/i.test(tClean)) return "2.7T";
    if (/^3\.2(T|MM)?$/i.test(tClean)) return "3.2T";
    if (/^4\.5(T|MM)?$/i.test(tClean)) return "4.5T";
    if (/^(5|5\.0)(T|MM)?$/i.test(tClean)) return "5.0T";
  }

  // Combine fields for pattern extraction
  const textToSearch = [tField, sField, lineField, nameField, codeField].filter(Boolean).join(" ");

  // Pattern A: explicitly prefixed or suffixed with T, mm, ㎜ or 두께
  const patterns = [
    { regex: /(?<![\d.])1\.8\s*(?:T|t|mm|㎜|\(T\)|두께)/i, result: "1.8T" },
    { regex: /(?<![\d.])(?:2\.0|2)\s*(?:T|t|mm|㎜|\(T\)|두께)(?![\d.])/i, result: "2.0T" },
    { regex: /(?<![\d.])2\.2\s*(?:T|t|mm|㎜|\(T\)|두께)/i, result: "2.2T" },
    { regex: /(?<![\d.])2\.7\s*(?:T|t|mm|㎜|\(T\)|두께)/i, result: "2.7T" },
    { regex: /(?<![\d.])3\.2\s*(?:T|t|mm|㎜|\(T\)|두께)/i, result: "3.2T" },
    { regex: /(?<![\d.])4\.5\s*(?:T|t|mm|㎜|\(T\)|두께)/i, result: "4.5T" },
    { regex: /(?<![\d.])(?:5\.0|5)\s*(?:T|t|mm|㎜|\(T\)|두께)(?![\d.])/i, result: "5.0T" },
  ];

  for (const { regex, result } of patterns) {
    if (regex.test(textToSearch)) {
      return result;
    }
  }

  // Pattern B: "두께 1.8", "두께: 2.0", "두께 2"
  const prefixMatch = textToSearch.match(/두께\s*[:\-_]?\s*(1\.8|2\.0|2|2\.2|2\.7|3\.2|4\.5|5\.0|5)(?![\d.])/i);
  if (prefixMatch) {
    const val = prefixMatch[1];
    if (val === "1.8") return "1.8T";
    if (val === "2" || val === "2.0") return "2.0T";
    if (val === "2.2") return "2.2T";
    if (val === "2.7") return "2.7T";
    if (val === "3.2") return "3.2T";
    if (val === "4.5") return "4.5T";
    if (val === "5" || val === "5.0") return "5.0T";
  }

  // Pattern C: standalone numbers in size text or division name
  const genericMatch = textToSearch.match(/(?<![\d.])(1\.8|2\.0|2\.2|2\.7|3\.2|4\.5|5\.0)(?![\d.])/);
  if (genericMatch) {
    const val = genericMatch[1];
    return `${parseFloat(val).toFixed(1)}T`;
  }

  return "두께 정보 없음";
};

/**
 * 영어/영문기호 형태 및 패턴 명칭(square, .wood 등)을 한국어 직관적 명칭(450각, 우드 등)으로 표준화합니다.
 */
export function formatShapeOrPattern(value) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string" && typeof value !== "number") return "";
  const val = String(value).trim();
  if (!val) return "";
  const lower = val.toLowerCase().replace(/^\./, '');
  
  if (lower === "square" || lower === "450square" || lower === "450" || lower === "kcc_square") {
    return "450각";
  }
  if (lower === "600square" || lower === "600") {
    return "600각";
  }
  if (lower === "wood" || lower === "kcc_wood") {
    return "우드";
  }
  if (lower === "tile" || lower === "wood_tile") {
    return "타일";
  }
  if (lower === "marble") {
    return "마블";
  }
  if (lower === "stone") {
    return "스톤";
  }
  if (lower === "concrete") {
    return "콘크리트";
  }
  if (lower === "carpet" || lower === "carpet_tile") {
    return "카펫";
  }
  
  if (val.startsWith('.')) {
    return val.substring(1);
  }
  
  return val;
}

import { isDecoTile, getRecommendedAdhesive } from "./decotileUtils.js";
import { getDongshinMajorCategory } from "./dongshinUtils.js";
import { NOX_PRODUCT_BY_CODE } from "../data/noxProductData.generated.js";

export function normalizeProductDetails(item) {
  if (!item) return item;
  if (isImportedCatalogProduct(item)) return item;
  try {
    if (isDecoTile(item)) {
      item.adhesive = "데코타일 본드";
      if (item.specs) {
        item.specs.adhesive = "데코타일 본드";
      }
    } else {
      item.adhesive = getRecommendedAdhesive(item);
    }

    if (item.category === "마루") {
      const { materialType, displayLine } = getMaterialTypeAndLine(item);
      item.materialType = materialType;
      item.displayLine = displayLine;
    }
    if (item.category === "장판") {
      item.thickness = getNormalizedThickness(item);
    }
    if (isKccTrendyProduct(item)) {
      const trendyInfo = getKccTrendyInfo(item);
      if (trendyInfo) {
        item.thickness = trendyInfo.thickness;
        if (!item.specs) item.specs = {};
        item.specs.thickness = trendyInfo.thickness;
        item.specs.size = trendyInfo.size;
        item.specs.packing = trendyInfo.packing;
        item.specs.pcs_per_box = trendyInfo.pcsPerBox;
        item.specs.area = trendyInfo.areaPerBox;
        item.shape = trendyInfo.group;
        item.line = trendyInfo.lineup;
      }
    }
    if (item.shape) {
      item.shape = formatShapeOrPattern(item.shape);
    }
    if (item.line && typeof item.line === 'string' && (item.line.startsWith('.') || item.line.toLowerCase() === 'square' || item.line.toLowerCase() === 'wood')) {
      item.line = formatShapeOrPattern(item.line);
    }
    if (item.pattern) {
      item.pattern = formatShapeOrPattern(item.pattern);
    }
    // 녹수 2000·3000 시리즈 가격 비노출 정책: 원본 단가는 rawPrice/original_price에 보존하고 price는 0(가격문의)으로 통일
    if (isNoxConsultingProduct(item)) {
      if (item.rawPrice === undefined && item.price !== undefined) {
        item.rawPrice = item.price;
        item.original_price = item.price;
      }
      item.price = 0;
      item.isPriceInquiry = true;
    }
  } catch (err) {
    console.error("normalizeProductDetails error:", err);
  }
  return item;
}

export const LX_50_PATTERN_MAP = {
  'XCF4531': '코지 콘크리트',
  'XCF4541': '베인 샌드스톤',
  'XCF4481': '크리마마필 화이트',
  'XCF4482': '크리마마필 그레이',
  'XCF3612': '스탠다드 베인',
  'XCF3621': '텐더 그레이',
  'XCF3622': '스페이스 그레이',
  'XCFS011': '솔티 화이트',
  'XCFS012': '솔티 그레이지',
  'XCFW011': '스노우 우드',
  'XCF3441': '골드 템퍼',
  'XCF3442': '다크 템퍼',
  'XCF3451': '애쉬 오크',
  'XCF4023': '내추럴 오크',
  'XCF4043': '워시 오크'
};

export const KCC_20_PATTERN_MAP = {
  'NK20-4951': '유로 그레이',
  'NK20-5041': '바살트 몬드리안',
  'NK20-4523': '젠틀 화이트 오크',
  'NK20-4121': '로지 위시오크',
  'NK20-4186': '스탠다드 오크'
};

export function getCleanProductCode(product) {
  if (!product) return '';
  const raw = product.product_code ?? product.code ?? '';
  let c = String(raw).trim();
  if (!c) return '';

  if (/^(SUB|ITEM|TEMP|DUMMY)-/i.test(c) || (product.category === '부자재' && /^SUB-/i.test(c))) {
    return '';
  }

  c = c.replace(/\s*\(2\)\s*$/i, '').replace(/\s*\(\d+(\.\d+)?(T|MM)?\)$/i, '').trim();
  return c;
}

export function getCleanProductName(product, explicitCode) {
  if (!product) return '';
  const c = explicitCode !== undefined ? explicitCode : getCleanProductCode(product);

  if (c && LX_50_PATTERN_MAP[c]) return LX_50_PATTERN_MAP[c];
  if (c && KCC_20_PATTERN_MAP[c]) return KCC_20_PATTERN_MAP[c];

  const rawName = product.product_name ?? product.name ?? product.title ?? '';
  let name = String(rawName).replace(/\s*\(2\)\s*$/i, '').trim();
  if (!name) return '';

  const normName = name.replace(/\s*\(\d+(\.\d+)?(T|MM)?\)$/i, '').trim();
  if (c && normName.toLowerCase() === c.toLowerCase()) {
    return '';
  }

  name = name.replace(/^(LX하우시스|LX|LG|KCC글라스|KCC|현대L&C|현대|동신포리마|동신|재영|이건|구정|동화|개나리|신한|DID)\s*/i, '').trim();

  if (c) {
    const codeRegex = new RegExp('\\b' + c.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\b', 'gi');
    name = name.replace(codeRegex, '').trim();
  }

  name = name.replace(/^엑스컴포트\s*/i, '').trim();
  name = name.replace(/\s*\(\d+(\.\d+)?(T|MM)?\)$/gi, '').trim();

  if (!name || (c && name.toLowerCase() === c.toLowerCase())) {
    return '';
  }

  return name;
}

export function formatProductTitle(product) {
  if (!product) return '상품정보 확인 중';
  if (isImportedCatalogProduct(product)) return importedProductFacts(product).name;
  const code = getCleanProductCode(product);
  const brand = (product.brand || '').trim();
  const family = product.family || product.line || '';

  if (brand.includes('이건') || (product.name && String(product.name).startsWith('이건마루'))) {
    const rawName = String(product.product_name ?? product.name ?? product.title ?? '').trim();
    if (rawName.startsWith('이건마루')) {
      return rawName;
    }
    const line = product.line || '';
    return `이건마루 ${line} ${rawName}`.replace(/\s+/g, ' ').trim();
  }

  if ((brand.includes('KCC') || (product.name && product.name.includes('KCC'))) && (product.category === '데코타일' || !product.category)) {
    const rawName = product.name || product.product_name || product.title || '';
    if (rawName.startsWith('KCC 센스타일 프로') || rawName.startsWith('KCC 센스레이') || rawName.startsWith('KCC 센스타일 트랜디')) {
      return rawName;
    }
    const pattern = (product.pattern || '').trim();
    const patternPrefix = pattern ? `${pattern} ` : '';

    if (family === '센스타일 프로' || family.includes('센스타일 프로') || family.includes('프로') || (code && (code.startsWith('GW') || code.startsWith('GS') || /^\d{5}[PMCMG]$/.test(code)))) {
      if (code) return `KCC 센스타일 프로 ${patternPrefix}${code} (3.0T)`.replace(/\s+/g, ' ');
    }
    if (family === '센스타일 트랜디' || family.includes('트랜디') || family.includes('트렌디') || /^T[SW]/i.test(code)) {
      if (code) return `KCC 센스타일 트랜디 ${patternPrefix}${code} (3.0T)`.replace(/\s+/g, ' ');
    }
    if (family === '센스레이' || family.includes('센스레이') || (code && code.startsWith('B'))) {
      if (code) return `KCC 센스레이 ${patternPrefix}${code} (5.0T)`.replace(/\s+/g, ' ');
    }
  }

  if ((brand.includes('동신') || (product.name && product.name.includes('동신'))) && (product.category === '데코타일' || !product.category)) {
    const major = getDongshinMajorCategory(product);
    let thickness = String(product.thickness || (product.specs && product.specs.thickness) || '').trim();
    if (thickness && !thickness.endsWith('T') && /^\d+(\.\d+)?$/.test(thickness)) {
      thickness = thickness + 'T';
    }
    const tStr = thickness ? ` (${thickness})` : '';
    if (code) {
      return `동신 ${major} ${code}${tStr}`.replace(/\s+/g, ' ');
    }
  }

  if ((brand.includes('LX') || brand.includes('LX하우시스') || (product.name && product.name.includes('LX'))) && (product.category === '데코타일' || !product.category)) {
    if (family.includes('에코노플러스') || (code && /^DE[TW]\d{4}/i.test(code)) || (product.id && String(product.id).includes('에코노플러스'))) {
      const pattern = (product.pattern_name || product.pattern || product.name || '').trim();
      if (code && pattern) {
        return `${code} ${pattern}`;
      }
      if (code) return code;
    }
    if (
      family.includes('프레스티지') ||
      family.toUpperCase().includes('PRESTG') ||
      (code && /^PT[TW]\d{4}$/i.test(code)) ||
      (product.id && String(product.id).includes('프레스티지'))
    ) {
      let pattern = (product.pattern || product.pattern_name || product.name || '').trim();
      if (code && pattern.toUpperCase().includes(code.toUpperCase())) {
        pattern = pattern
          .replace(/^(LX\s*하우시스|LX)?\s*(프레스티지(\s*5T)?)\s*/i, '')
          .replace(new RegExp(code, 'ig'), '')
          .trim();
      }
      if (code && pattern) {
        return `프레스티지 5T ${code} ${pattern}`;
      }
      if (code) return `프레스티지 5T ${code}`;
    }
  }

  if ((brand.includes('녹수') || brand.includes('NOX') || (product.name && product.name.includes('녹수'))) && (product.category === '데코타일' || !product.category)) {
    const noxItem = NOX_PRODUCT_BY_CODE.get(code);
    if (noxItem) {
      return `NOX ${noxItem.lineup} ${noxItem.code} ${noxItem.pattern} (3.0T)`.replace(/\s+/g, ' ');
    }
  }

  const name = getCleanProductName(product, code);

  let thickness = String(product.thickness || (product.specs && product.specs.thickness) || '').trim();
  if (thickness) {
    thickness = thickness.replace(/MM/i, 'mm').trim();
    if (!thickness.endsWith('T') && /^\d+(\.\d+)?$/.test(thickness)) {
      thickness = thickness + 'T';
    }
  }

  let identity = '';
  if (code && name && code.toLowerCase() !== name.toLowerCase()) {
    const cleanC = code.toLowerCase().replace(/[\s\-_()]/g, '');
    const cleanN = name.toLowerCase().replace(/[\s\-_()]/g, '');
    if (cleanN.includes(cleanC)) {
      identity = name;
    } else if (cleanC.includes(cleanN)) {
      identity = code;
    } else {
      identity = `${code} | ${name}`;
    }
  } else if (code) {
    identity = code;
  } else if (name) {
    identity = name;
  } else {
    identity = '상품정보 확인 중';
  }

  return thickness ? `${identity} (${thickness})` : identity;
}

export const formatFlooringProductName = formatProductTitle;

export const getProductUnit = (product) => {
  if (!product) return '평';
  if (isImportedCatalogProduct(product)) return importedProductFacts(product).unit;
  if (product.category === '장판') return 'm';
  if (product.category === '데코타일') return 'BOX';
  if (product.category === '마루') return '평';
  if (product.category === '카페트타일') {
    if (/스완|SWAN/i.test(String(product.brand || ''))) {
      const unit = String(product.unit || '');
      return unit.includes('㎡') && !unit.includes('박스') ? '㎡' : 'BOX';
    }
    return product.unit || '평';
  }
  if (product.category === '부자재') return product.unit || '개';
  if (product.category === '벽지') {
    const brand = product.brand || "";
    const name = product.name || product.product_name || "";
    const line = product.line || "";
    const spec = product.spec || (product.specs && product.specs.size) || "";
    
    const lineClean = line.replace(/\s+/g, '');
    const nameClean = name.replace(/\s+/g, '');
    
    if (brand === '서울' && (lineClean.includes('소폭') || nameClean.includes('소폭') || spec.includes('53'))) {
      return 'BOX';
    }
    if (brand === '개나리' && (lineClean.includes('소폭') || nameClean.includes('소폭') || lineClean.includes('스토리'))) {
      return 'BOX';
    }
    if (brand === 'LX' && (lineClean.includes('소폭') || nameClean.includes('소폭') || spec.includes('53'))) {
      return 'BOX';
    }
    return '롤';
  }
  return product.unit || '평';
};

/**
 * 녹수(NOX) 2000 및 3000 시리즈 판별 유틸리티
 * - 에코홈2000 (NEH 코드 등)
 * - 오키드3000 (NOT, NOW 코드 등)
 * - 전체 사이트에서 판매가격 비노출 ('가격문의') 및 견적문의 연동 대상
 */
export function isNoxConsultingProduct(product) {
  if (!product) return false;
  const brand = String(product.brand || product.brands?.name || '').trim().toUpperCase();
  const isNoxBrand = brand.includes('녹수') || brand.includes('NOX');

  const line = String(product.line || product.series || product.description || '').replace(/\s+/g, '');
  const name = String(product.name || product.product_name || '').replace(/\s+/g, '');
  const rawCode = String(product.code || product.product_code || '').trim().toUpperCase();
  const cleanCode = rawCode.replace(/\s+/g, '');

  const has2000 = line.includes('2000') || name.includes('2000') || cleanCode.startsWith('NEH');
  const has3000 = line.includes('3000') || name.includes('3000') || cleanCode.startsWith('NOT') || cleanCode.startsWith('NOW');

  if (isNoxBrand && (has2000 || has3000)) return true;
  if (cleanCode.startsWith('NEH-') || cleanCode.startsWith('NOT-') || cleanCode.startsWith('NOW-')) return true;

  return false;
}

export * from "./eagonUtils.js";

