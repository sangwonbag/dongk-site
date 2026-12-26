import { vatIncluded } from "../../utils/vatIncluded.js";
import { isCaseForMaterial, splitCaseMaterials } from "../../utils/constructionCaseMatcher";
import { getCasePhotos, getMaterialCasePhotos } from "../../utils/constructionPreview.js";
import maruGrids from "../../generated/maruGrids.json";
import { addCarpetViews, previewLabel } from "../../utils/carpetGallery.js";
import carpetGrids from "../../generated/carpetGrids.json";
import { scenesLast } from "../../utils/scenesLast.js";
import { addDecoGrid } from "../../utils/decoGrid.js";
import decoGrids from "../../generated/decoGrids.json";
import { uniqueGallery } from "../../utils/galleryIdentity.js";
import galleryIdentities from "../../generated/galleryIdentities.json";
import React, { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { 
  ArrowLeft, 
  Phone, 
  FileText, 
  BookOpen, 
  ShoppingCart, 
  Clock, 
  MapPin, 
  ChevronRight,
  ShieldCheck,
  CheckCircle,
  HelpCircle,
  AlertTriangle,
  Calculator,
  X,
  Maximize2
} from "lucide-react";
import MainLayout from "../../components/layout/MainLayout";
import { ProductImage } from "../../components/ui";
import { useEstimateCart } from "../../contexts/EstimateCartContext";
import { KAKAO_CHAT_URL } from "../../constants/contact";
import { getValidGalleryImages, getDetailImage, getThumbnailImage } from "../../utils/galleryUtils";
import { getMaterialImagePath } from "../../utils/materialImageResolver";
import { getProductImageUrl, sortProductImagesByType } from "../../utils/productImageResolver";
import { supabase } from "../../lib/supabaseClient";
import SEO from "../../components/seo/SEO";
import { quoteProductSeo } from "../../data/quoteSearchSeo.mjs";
import { seoCanonicalProductId } from "../../data/seoCanonicalProduct.mjs";
import { useAuth } from "../../contexts/AuthContext";
import { 
  getComputedBrand, 
  normalizeProductDetails, 
  formatProductTitle, 
  getProductUnit, 
  formatShapeOrPattern,
  isKccTrendyProduct,
  isKccDecotileProduct,
  getKccTrendyInfo,
  KCC_TRENDY_SPECS,
  isNoxConsultingProduct
} from "../../utils/brandUtils";
import { 
  isDongshinDecoProduct, 
  getDongshinDetailInfo 
} from "../../utils/dongshinDetailUtils";
import DongshinDetailSection from "../../components/product/DongshinDetailSection";
import ProductDetailImages from "../../components/product/ProductDetailImages";
import ConstructionCaseExamples from "../../components/product/ConstructionCaseExamples";
import ImageLightboxModal from "../../components/common/ImageLightboxModal";
import { getProductDetailImages } from "../../services/productDetailImageService";
import { normalizeImagePath, getUniqueProductImages } from "../../utils/galleryNormalizer";
import { fetchProductDetailBySlugOrId, getCachedProduct, productDetailMemoryCache } from "../../utils/supabaseFetcher";
import { isProductSoldOut } from "../../utils/soldOutUtils";

import { imageManifest as cachedImageManifest } from "../../data/materialImageManifest.generated";
async function getLocalImageManifestData() {
  return cachedImageManifest || [];
}

import { isDecoTile, DECOTILE_NOTICE_TEXT } from "../../utils/decotileUtils";
import { HIDE_SUB_MATERIALS, isSubMaterialCategory } from "../../config/categoryConfig";
import { 
  isEagonProduct, 
  getEagonLineupGroup, 
  getEagonSpecKey, 
  getEagonMaterialType, 
  getEagonColorName, 
  getEagonSiblingProducts 
} from "../../utils/eagonUtils";

import { 
  isHansolProduct, 
  getHansolGroup, 
  getHansolSpec, 
  HANSOL_SPEC_LABEL_MAP 
} from "../../utils/hansolUtils";
import { 
  isLxEconoPlusProduct, 
  getLxEconoPlusSpecType 
} from "../../utils/lxEconoPlusUtils";
import LxEconoPlusDetailSection from "../../components/material/LxEconoPlusDetailSection";
import {
  isLxPrestigeProduct,
  getLxPrestigeSpecType,
  hasLxPrestigeEir,
  LX_PRESTIGE_SPEC_INFO
} from "../../utils/lxPrestigeUtils";
import LxPrestigeDetailSection from "../../components/material/LxPrestigeDetailSection";
import {
  isLxCatalogProduct,
  enrichLxProduct,
  getLxCatalogProduct
} from "../../utils/lxProductUtils";
import LxCatalogDetailSection from "../../components/material/LxCatalogDetailSection";
import {
  isJaeyoungDecoProduct,
  getJaeyoungDetailInfo
} from "../../utils/jaeyoungDetailUtils";
import JaeyoungDetailSection from "../../components/product/JaeyoungDetailSection";
import { JAEYOUNG_IMAGE_MAP } from "../../data/jaeyoungImageMap.generated";
import {
  isNoxProduct,
  getNoxDetailInfo
} from "../../utils/noxDetailUtils";
import NoxDetailSection from "../../components/product/NoxDetailSection";
import { NOX_IMAGE_MAP } from "../../data/noxImageMap.generated";
import { getUniCatalogSpec, enrichUniCatalogProduct } from "../../utils/uniCatalogSpecs.js";
import { dedupeAdjacentSeoText } from "../../utils/seoDisplayName.js";
import "./MaterialDetail.css";

// Eagon flooring sub-classification / upper category helper
const getEagonUpperCategory = (line = "") => {
  const norm = String(line).replace(/\s+/g, "").toLowerCase();
  if (norm.includes("라르고")) return "원목마루";
  if (norm.includes("포레스타") || norm.includes("제나")) return "천연마루";
  return "강마루";
};

const getEagonClassification = (line = "") => getEagonUpperCategory(line);

// Eagon line-based directory folders helper
const getEagonImageFolder = (line = "") => {
  const norm = String(line).replace(/\s+/g, "").toLowerCase();
  
  if (norm.includes("라르고솔레190t1")) return "원목마루/라르고 솔레 190 T1";
  if (norm.includes("라르고솔레190t3")) return "원목마루/라르고 솔레 190 T3";
  if (norm.includes("라르고솔레150t4")) return "원목마루/라르고 솔레 150 T4";
  if (norm.includes("라르고솔레240t4")) return "원목마루/라르고 솔레 150 T4";
  if (norm.includes("라르고")) return "원목마루/라르고 솔레 190 T3";
  
  if (norm.includes("제나내추럴") || norm.includes("제나")) return "천연마루/제나 내추럴";
  if (norm.includes("포레스타g")) return "천연마루/포레스타 G";
  if (norm.includes("포레스타")) return "천연마루/포레스타";
  
  if (norm.includes("그린스퀘어")) return "프리미엄 강마루/그린";
  if (norm.includes("그린")) return "프리미엄 강마루/그린";
  
  if (norm.includes("세라플렉스s") || norm.includes("세라플렉스")) return "강마루/세라 플렉스S";
  if (norm.includes("세라베이직")) return "강마루/세라/세라베이직";
  if (norm.includes("세라블렌딩") || norm.includes("세라블랜딩")) return "강마루/세라/세라블랜딩";
  if (norm.includes("세라")) return "강마루/세라/세라";
  
  return null;
};

// Eagon image resolver cache for O(1) lookups
const eagonProductImageCache = new Map();
const eagonFolderImagesCache = new Map();

// Eagon image resolver helper matching file directories and naming patterns
const resolveEagonProductImage = (mat) => {
  if (!mat) return "/images/no-image.svg";
  
  if (mat.image_url && mat.image_url !== "/images/no-image.svg") return mat.image_url;
  if (mat.image && mat.image !== "/images/no-image.svg") return mat.image;
  if (mat.thumbnail && mat.thumbnail !== "/images/no-image.svg") return mat.thumbnail;

  const brandStr = mat.brand || "";
  if (brandStr !== '이건' && brandStr !== '이건마루' && !isEagonProduct(mat)) return "/images/no-image.svg";

  const cacheKey = `${mat.code || ''}_${mat.line || ''}_${mat.name || ''}`;
  if (eagonProductImageCache.has(cacheKey)) {
    return eagonProductImageCache.get(cacheKey);
  }
  
  const line = mat.line || mat.description || "";
  const folder = getEagonImageFolder(line);
  if (!folder) {
    eagonProductImageCache.set(cacheKey, "/images/no-image.svg");
    return "/images/no-image.svg";
  }
  
  const matName = mat.name || "";
  const manifestList = cachedImageManifest || [];

  let folderImages = eagonFolderImagesCache.get(folder);
  if (!folderImages) {
    folderImages = manifestList.filter(img => 
      img.brand === '이건' && 
      img.series.replace(/\\/g, '/').replace(/\s+/g, '').toLowerCase() === folder.replace(/\s+/g, '').toLowerCase()
    );
    eagonFolderImagesCache.set(folder, folderImages);
  }
  
  const cleanTerm = (term) => String(term).replace(/[^a-zA-Z0-9가-힣]/g, '').replace(/뮬/g, '물').toLowerCase().trim();
  
  const normMatName = cleanTerm(matName);
  const normMatNameNoNew = cleanTerm(matName.replace(/^뉴\s*/, ''));
  
  let found = folderImages.find(img => {
    const lastDot = img.fileName.lastIndexOf('.');
    const nameOnly = lastDot !== -1 ? img.fileName.slice(0, lastDot) : img.fileName;
    const normFile = cleanTerm(nameOnly);
    
    return normFile === normMatName || 
           normFile === normMatNameNoNew || 
           normMatName.includes(normFile) || 
           normFile.includes(normMatName);
  });
  
  if (found) {
    eagonProductImageCache.set(cacheKey, found.fullPublicPath);
    return found.fullPublicPath;
  }
  
  // Fallbacks:
  let fallbackUrl = "/images/placeholders/material-placeholder.jpg";
  if (folderImages.length > 0) {
    fallbackUrl = folderImages[0].fullPublicPath;
  }
  eagonProductImageCache.set(cacheKey, fallbackUrl);
  return fallbackUrl;
};

const resolveMaterialImageWithEagon = (mat) => {
  if (mat && (mat.brand === '이건' || mat.brand === '이건마루' || isEagonProduct(mat))) {
    return resolveEagonProductImage(mat);
  }
  return getMaterialImagePath(mat);
};

// Eagon product specification mappings helper
const getEagonInfo = (line = "") => {
  const normLine = String(line).replace(/\s+/g, "").toLowerCase();

  // 1. 원목마루 / 라르고
  if (normLine.includes("라르고")) {
    let thickness = "14T, 원목 4mm";
    let size = "T14(4) × W240 × L2,200mm";
    if (normLine.includes("190t3")) {
      thickness = "14T, 원목 3mm";
      size = "T14(3) × W190 × L1,900mm";
    } else if (normLine.includes("190t1")) {
      thickness = "12T, 원목 1.2mm";
      size = "T12(1.2) × W190 × L1,900mm";
    } else if (normLine.includes("150t4")) {
      thickness = "14T, 원목 4mm";
      size = "상담 확인 필요";
    }
    
    return {
      classification: "원목마루",
      features: [
        "천연 원목 표면의 프리미엄 원목마루",
        "시간이 흐를수록 원목 특유의 깊고 중후한 멋이 더해지는 고급 마루",
        "최고급 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "프리미엄 절삭 방식 적용",
        "고급 주거공간, 넓은 거실, 고급 인테리어 현장에 적합"
      ],
      spaces: ["고급 주거공간", "넓은 거실", "프리미엄 아파트", "고급 빌라", "쇼룸"],
      thickness,
      size,
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "프리미엄 거실 적용 예시", subtitle: "넓은 공간에 어울리는 고급 원목 질감" },
        { title: "고급 주택 침실 적용 예시", subtitle: "차분하고 자연스러운 원목 분위기" },
        { title: "쇼룸·상업공간 적용 예시", subtitle: "품격 있는 프리미엄 공간 연출" }
      ]
    };
  }

  // 2. 천연마루 / 제나 내추럴 or 포레스타
  if (normLine.includes("제나")) {
    return {
      classification: "천연마루",
      features: [
        "천연 원목 무늬목을 적용한 프리미엄 천연마루",
        "숲의 사계절을 담은 자연스러운 색감과 질감",
        "최고급 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "주거공간, 거실, 침실, 프리미엄 리모델링 현장에 적합"
      ],
      spaces: ["아파트 거실", "침실", "주거 리모델링", "고급 주택", "아이방"],
      thickness: "상담 확인 필요",
      size: "상담 확인 필요",
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "아파트 거실 적용 예시", subtitle: "자연스러운 천연 무늬목 분위기" },
        { title: "침실 적용 예시", subtitle: "따뜻하고 편안한 우드톤" },
        { title: "리모델링 공간 적용 예시", subtitle: "밝고 고급스러운 마루 연출" }
      ]
    };
  }

  if (normLine.includes("포레스타")) {
    const isG = normLine.includes("포레스타g");
    return {
      classification: "천연마루",
      features: [
        "천연 원목 무늬목을 적용한 프리미엄 천연마루",
        "숲의 사계절을 담은 자연스러운 색감과 질감",
        "최고급 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "주거공간, 거실, 침실, 프리미엄 리모델링 현장에 적합"
      ],
      spaces: ["아파트 거실", "침실", "주거 리모델링", "고급 주택", "아이방"],
      thickness: isG ? "11T" : "10.5T",
      size: isG ? "T11 × W190 × L1,900mm" : "T10.5 × W165 × L1,200mm",
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "아파트 거실 적용 예시", subtitle: "자연스러운 천연 무늬목 분위기" },
        { title: "침실 적용 예시", subtitle: "따뜻하고 편안한 우드톤" },
        { title: "리모델링 공간 적용 예시", subtitle: "밝고 고급스러운 마루 연출" }
      ]
    };
  }

  // 3. 프리미엄 강마루 / 그린 스퀘어
  if (normLine.includes("그린스퀘어")) {
    let size = "T10.5 × W597 × L597mm";
    if (normLine.includes("395")) size = "T10.5 × W395 × L800mm";
    
    return {
      classification: "프리미엄 강마루",
      features: [
        "천연 스톤 디자인 사각 강마루",
        "10.5mm 프리미엄 강마루",
        "3D 엠보싱과 고강도 HPM 적용",
        "최고급 내수 합판 사용",
        "거실, 상업공간, 쇼룸, 카페 등에 적합"
      ],
      spaces: ["거실 포인트", "상업공간", "카페", "쇼룸", "스톤 분위기 공간"],
      thickness: "10.5T",
      size: size,
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "거실 포인트 적용 예시", subtitle: "스톤 디자인 사각 패턴" },
        { title: "카페·상가 적용 예시", subtitle: "감각적인 바닥 포인트" },
        { title: "쇼룸 적용 예시", subtitle: "넓은 공간에 어울리는 석재 느낌" }
      ]
    };
  }

  // 4. 프리미엄 강마루 / 그린
  if (normLine.includes("그린")) {
    let size = "T10.5 × W165 × L1,200mm";
    if (normLine.includes("230")) size = "T10.5 × W230 × L2,430mm";
    else if (normLine.includes("190")) size = "T10.5 × W190 × L1,615mm";
    else if (normLine.includes("125")) size = "T10.5 × W125 × L800mm";
    
    return {
      classification: "프리미엄 강마루",
      features: [
        "10.5mm 프리미엄 강마루",
        "3D 엠보싱과 고강도 HPM 적용",
        "최고급 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "우드 디자인과 스톤 디자인을 함께 제공",
        "아파트, 주거공간, 상업공간 모두에 적합"
      ],
      spaces: ["아파트 전체 시공", "거실", "주방", "상업공간", "사무실", "카페"],
      thickness: "10.5T",
      size: size,
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "아파트 전체 시공 예시", subtitle: "내구성과 디자인을 함께 고려한 강마루" },
        { title: "거실·주방 적용 예시", subtitle: "생활 공간에 어울리는 안정적인 표면" },
        { title: "상업공간 적용 예시", subtitle: "고강도 HPM으로 관리가 쉬운 공간" }
      ]
    };
  }

  // 5. 강마루 / 세라 플렉스 S
  if (normLine.includes("세라플렉스s") || normLine.includes("플렉스")) {
    let size = "T7.5 × W165 × L1,200mm";
    if (normLine.includes("395")) size = "T7.5 × W395 × L800mm";
    
    return {
      classification: "강마루",
      features: [
        "우드 & 스톤 디자인 강마루",
        "3D 엠보싱과 고강도 HPM 적용",
        "친환경 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "합리적인 가격대의 프리미엄 강마루 라인"
      ],
      spaces: ["아파트", "거실", "침실", "오피스", "상가"],
      thickness: "7.5T",
      size: size,
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "아파트 전체 시공 예시", subtitle: "실용성과 고급스러운 분위기 연출" },
        { title: "침실 적용 예시", subtitle: "부담 없고 차분한 바닥 톤" },
        { title: "상가·오피스 적용 예시", subtitle: "스크래치 걱정 없는 강한 표면 강마루" }
      ]
    };
  }

  // 6. 강마루 / 세라 블렌딩
  if (normLine.includes("세라블렌딩") || normLine.includes("블렌딩")) {
    return {
      classification: "강마루",
      features: [
        "회화적인 표면 디자인",
        "고강도 HPM 적용",
        "친환경 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "감각적인 인테리어 공간에 적합"
      ],
      spaces: ["아파트 거실", "침실", "방", "원룸", "임대 주택", "실속형 리모델링"],
      thickness: "7.5T",
      size: "T7.5 × W115 × L800mm",
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "아파트 전체 시공 예시", subtitle: "회화적인 표면 질감 연출" },
        { title: "침실 적용 예시", subtitle: "따뜻하고 아늑한 침실 바닥" },
        { title: "임대 주택 적용 예시", subtitle: "오래 쓸 수 있는 단단하고 깔끔한 마루" }
      ]
    };
  }

  // 7. 강마루 / 세라 베이직
  if (normLine.includes("세라베이직")) {
    return {
      classification: "강마루",
      features: [
        "6.2T 실속형 강마루",
        "3D 엠보싱과 고강도 HPM 적용",
        "친환경 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "합리적인 예산의 주거 시공에 적합"
      ],
      spaces: ["아파트 거실", "침실", "방", "원룸", "임대 주택", "실속형 리모델링"],
      thickness: "6.2T",
      size: "T6.2 × W115 × L800mm",
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "아파트 전체 시공 예시", subtitle: "합리적인 실속형 강마루" },
        { title: "침실 적용 예시", subtitle: "부담 없는 우드톤 공간" },
        { title: "원룸·임대 주택 적용 예시", subtitle: "관리가 쉬운 실용적인 마루" }
      ]
    };
  }

  // 8. 강마루 / 세라
  if (normLine.includes("세라")) {
    return {
      classification: "강마루",
      features: [
        "다양한 우드 컬러를 갖춘 기본 강마루",
        "고강도 HPM 적용",
        "친환경 내수 합판 사용",
        "친환경 최우수 SE0 등급",
        "아파트, 빌라, 주거 리모델링에 적합"
      ],
      spaces: ["아파트 거실", "침실", "방", "원룸", "임대 주택", "실속형 리모델링"],
      thickness: "7.5T",
      size: "T7.5 × W95 × L800mm",
      packing: "상담 확인 필요",
      spaceExamples: [
        { title: "아파트 전체 시공 예시", subtitle: "합리적인 실속형 강마루" },
        { title: "침실 적용 예시", subtitle: "부담 없는 우드톤 공간" },
        { title: "원룸·임대 주택 적용 예시", subtitle: "관리가 쉬운 실용적인 마루" }
      ]
    };
  }

  return {
    classification: "마루",
    features: [
      "이건마루의 정품 친환경 마루 제품입니다.",
      "최고급 내수 합판을 사용하여 온도/습도 변화에 뛰어난 안정성 보유",
      "친환경 최우수 SE0 등급 자재로 새집증후군 걱정 해소",
      "고강도 내마모 표면 설계로 스크래치와 찍힘에 강합니다."
    ],
    spaces: ["아파트", "빌라", "거실", "방", "상업공간"],
    thickness: "두께 확인 필요",
    size: "규격 확인 필요",
    packing: "상담 확인 필요",
    spaceExamples: [
      { title: "공간 전체 시공 예시", subtitle: "아늑하고 자연스러운 마루 분위기 연출" },
      { title: "방/침실 시공 예시", subtitle: "차분하고 편안한 공간 톤" },
      { title: "상업 시설 시공 예시", subtitle: "관리와 청소가 편리한 실용적인 연출" }
    ]
  };
};

// Helper function to generate virtual space examples dynamically based on category and product images
const getVirtualSpaceExamples = (product, galleryImages) => {
  const category = product?.category;
  const mainImage = product?.image || product?.thumbnail || "/images/deco_tile.png";
  
  // Extract simple URL strings from gallery images state (which can be objects or strings)
  const imageList = (galleryImages || []).map(img => {
    if (!img) return "";
    if (typeof img === 'string') return img;
    return img.detail || img.thumbnail || "";
  }).filter(Boolean);
  
  const img1 = imageList[0] || mainImage;
  const img2 = imageList[1] || imageList[0] || mainImage;
  const img3 = imageList[2] || imageList[1] || imageList[0] || mainImage;

  if (category === "데코타일") {
    const code = (product?.code || '').replace(/\s+/g, '').toUpperCase();
    let officeImg = img2;
    let officeSubtitle = "깔끔하고 실용적인 업무공간 연출";

    if (code === 'TS5502P') {
      officeImg = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5502P_사무실.jpg';
      officeSubtitle = "KCC 센스타일 트랜디 TS5502P 실제 사무공간 연출";
    } else if (code === 'TS5508P' || code === 'TS5508') {
      officeImg = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5508P_사무실.jpg';
      officeSubtitle = "KCC 센스타일 트랜디 TS5508P 실제 사무공간 연출";
    }

    return [
      { title: "상업공간 적용 예시", subtitle: "내구성과 관리가 중요한 매장 바닥에 적합", image: img1 },
      { title: "사무실 적용 예시", subtitle: officeSubtitle, image: officeImg },
      { title: "카페·매장 적용 예시", subtitle: "공간 분위기를 정리해주는 바닥 패턴", image: img3 }
    ];
  }

  if (category === "장판") {
    return [
      { title: "아파트 거실 적용 예시", subtitle: "생활감과 관리 편의성을 고려한 주거공간", image: img1 },
      { title: "방/침실 적용 예시", subtitle: "부드러운 분위기의 실내 바닥 연출", image: img2 },
      { title: "원룸·오피스텔 적용 예시", subtitle: "실용적인 소형 주거공간에 적합", image: img3 }
    ];
  }

  if (category === "마루") {
    return [
      { title: "프리미엄 거실 적용 예시", subtitle: "고급스러운 주거공간 연출", image: img1 },
      { title: "침실 적용 예시", subtitle: "따뜻하고 안정적인 공간 분위기", image: img2 },
      { title: "아파트 전체 시공 예시", subtitle: "공간 전체의 통일감을 높이는 마루", image: img3 }
    ];
  }

  if (category === "벽지") {
    return [
      { title: "거실 벽면 적용 예시", subtitle: "공간의 첫인상을 바꾸는 벽지 선택", image: img1 },
      { title: "침실 적용 예시", subtitle: "차분한 분위기의 벽면 연출", image: img2 },
      { title: "포인트월 적용 예시", subtitle: "한쪽 벽만 바꿔도 달라지는 공간", image: img3 }
    ];
  }

  if (category === "카페트타일") {
    return [
      { title: "사무실 적용 예시", subtitle: "흡음성과 관리성을 고려한 업무공간", image: img1 },
      { title: "회의실 적용 예시", subtitle: "차분하고 전문적인 공간 분위기", image: img2 },
      { title: "상업공간 적용 예시", subtitle: "깔끔한 바닥 마감과 편리한 유지관리", image: img3 }
    ];
  }

  if (category === "러버타일") {
    return [
      { title: "헬스장/체육관 적용 예시", subtitle: "충격 흡수와 소음 방지에 특화된 바닥 마감", image: img1 },
      { title: "공용시설/병원 적용 예시", subtitle: "위생적이고 미끄럼 방지가 우수한 공용 복도", image: img2 },
      { title: "상업시설 적용 예시", subtitle: "보행감이 뛰어나고 관리가 용이한 다목적 공간", image: img3 }
    ];
  }

  return [
    { title: "공간 적용 예시", subtitle: "현재 선택한 자재를 활용한 공간 미리보기", image: mainImage }
  ];
};

const enrichProduct = (raw) => {
  if (!raw) return null;
  let enriched = enrichUniCatalogProduct({ ...raw });
  if (enriched.brand === '이건') {
    const eagonInfo = getEagonInfo(enriched.line || enriched.description || enriched.name || "");
    if (eagonInfo) {
      enriched.thickness = eagonInfo.thickness;
      enriched.specs = {
        thickness: eagonInfo.thickness,
        size: eagonInfo.size,
        packing: eagonInfo.packing
      };
      enriched.features = eagonInfo.features;
      enriched.recommendedSpaces = eagonInfo.spaces;
    }
  }
  if (isKccTrendyProduct(enriched)) {
    const trendyInfo = getKccTrendyInfo(enriched);
    if (trendyInfo) {
      enriched.thickness = trendyInfo.thickness;
      enriched.shape = trendyInfo.group;
      enriched.line = trendyInfo.lineup;
      enriched.specs = {
        ...(enriched.specs || {}),
        thickness: trendyInfo.thickness,
        size: trendyInfo.size,
        packing: trendyInfo.packing,
        pcs_per_box: trendyInfo.pcsPerBox,
        area: trendyInfo.areaPerBox
      };
    }
  }
  if (isLxCatalogProduct(enriched)) {
    enriched = enrichLxProduct(enriched);
  }
  if (isDongshinDecoProduct(enriched)) {
    const dongshinInfo = getDongshinDetailInfo(enriched);
    if (dongshinInfo) {
      enriched.thickness = dongshinInfo.spec.thickness;
      enriched.line = dongshinInfo.groupName;
      enriched.subLine = dongshinInfo.lineupName;
      enriched.specs = {
        ...(enriched.specs || {}),
        thickness: dongshinInfo.spec.thickness,
        size: dongshinInfo.spec.size,
        packing: dongshinInfo.spec.packing,
        pcs_per_box: dongshinInfo.spec.pcs_per_box,
        area: dongshinInfo.spec.area,
        usage: dongshinInfo.spec.materialType,
        adhesive: dongshinInfo.spec.adhesive
      };
    }
  }
  if (isJaeyoungDecoProduct(enriched)) {
    const jyInfo = getJaeyoungDetailInfo(enriched);
    if (jyInfo) {
      enriched.brand = '재영';
      enriched.thickness = jyInfo.spec.thickness;
      enriched.line = jyInfo.lineup;
      enriched.product_name = jyInfo.productName;
      if (!enriched.name) enriched.name = jyInfo.productName;
      enriched.specs = {
        ...(enriched.specs || {}),
        thickness: jyInfo.spec.thickness,
        size: jyInfo.spec.size,
        packing: jyInfo.spec.packing,
        pcs_per_box: jyInfo.spec.pcs_per_box,
        area: jyInfo.spec.area,
        usage: jyInfo.spec.materialType,
        adhesive: jyInfo.spec.adhesive
      };
      const cleanCode = (enriched.code || enriched.product_code || '').replace(/\s+/g, '').toUpperCase();
      const mappedImgs = JAEYOUNG_IMAGE_MAP[cleanCode];
      if (mappedImgs && mappedImgs.length > 0) {
        enriched.thumbnail = mappedImgs[0];
        enriched.image = mappedImgs[0];
        enriched.images = mappedImgs;
        enriched.galleryImages = mappedImgs;
      }
    }
  }
  if (isNoxProduct(enriched)) {
    const noxInfo = getNoxDetailInfo(enriched);
    if (noxInfo) {
      enriched.brand = '녹수';
      enriched.thickness = noxInfo.spec.thickness;
      enriched.line = noxInfo.lineup;
      enriched.product_name = noxInfo.productName;
      if (!enriched.name) enriched.name = noxInfo.productName;
      if (noxInfo.pattern) enriched.pattern = noxInfo.pattern;
      enriched.specs = {
        ...(enriched.specs || {}),
        thickness: noxInfo.spec.thickness,
        size: noxInfo.spec.size,
        packing: noxInfo.spec.packing,
        pcs_per_box: noxInfo.spec.pcs_per_box,
        area: noxInfo.spec.area,
        usage: noxInfo.spec.materialType,
        adhesive: noxInfo.spec.adhesive
      };
      const cleanCode = (enriched.code || enriched.product_code || '').replace(/\s+/g, '').toUpperCase();
      const mappedImgs = NOX_IMAGE_MAP[cleanCode];
      if (mappedImgs && mappedImgs.length > 0) {
        enriched.thumbnail = mappedImgs[0];
        enriched.image = mappedImgs[0];
        enriched.images = mappedImgs;
        enriched.galleryImages = mappedImgs;
      }
    }
  }
  const normCode = (enriched.code || '').replace(/\s+/g, '').toUpperCase();
  if (normCode === 'TS5502P') {
    const officeImg = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5502P_사무실.jpg';
    const mainImg = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5502P.png';
    enriched.thumbnail = mainImg;
    enriched.image = mainImg;
    enriched.images = [mainImg, officeImg];
    enriched.galleryImages = [mainImg, officeImg];
    enriched.installationImages = [officeImg];
    if (!enriched.pattern) enriched.pattern = '우븐 / 카펫';
  } else if (normCode === 'TS5508P' || normCode === 'TS5508') {
    const officeImg = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5508P_사무실.jpg';
    const mainImg = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5508P.png';
    const cross90 = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5508 브러쉬 카펫.jpg_90cross.jpg';
    const cross180 = '/images/Thumbnail_Image/materials/데코타일/KCC/트렌디/KCC_센스타일_트랜디_450각_이미지/TS5508 브러쉬 카펫.jpg_180cross.jpg';
    enriched.thumbnail = mainImg;
    enriched.image = mainImg;
    enriched.images = [mainImg, officeImg, cross90, cross180];
    enriched.galleryImages = [mainImg, officeImg, cross90, cross180];
    enriched.installationImages = [officeImg];
    if (!enriched.pattern) enriched.pattern = '우븐 / 텍스타일';
  }
  if (enriched.code === 'TW 5120G' && !enriched.pattern) {
    enriched.pattern = '오크';
  }
  return enriched;
};

const isDirectPricingCategory = (product) => {
  if (!product) return false;
  if (isNoxConsultingProduct(product)) return false;
  // KCC 데코타일만 가격 노출 및 바로구매 지원
  return isKccDecotileProduct(product);
};

export default function MaterialDetail() {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart, setPendingDirectOrder } = useEstimateCart();
  const { user: currentUser } = useAuth();

  const id = decodeURIComponent(rawId || "");

  // Instant data initialization: reuse list state or memory cache for 0ms initial render
  const initialData = location.state?.initialProduct || getCachedProduct(rawId);

  const [item, setItem] = useState(() => enrichProduct(initialData));
  const isSoldOut = useMemo(() => isProductSoldOut(item), [item]);
  // 관리자·직원은 DB에 등록된 상품 매출가를 볼 수 있다. 다른 고객의 가격 노출은 기존 KCC 정책만 유지한다.
  const isKccDeco = isKccDecotileProduct(item);
  const isPrivilegedViewer = currentUser?.role === 'admin' || currentUser?.role === 'staff';
  const parseDisplayPrice = (v) => {
    const n = Number(String(v ?? 0).replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const displayedPrice = vatIncluded(parseDisplayPrice(item?.price) || parseDisplayPrice(item?.rawPrice));
  const showPrice = (isPrivilegedViewer || isKccDeco) && displayedPrice > 0;
  const [loading, setLoading] = useState(() => !initialData);
  const [error, setError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [fetchStatus, setFetchStatus] = useState(() => initialData ? 'success' : 'loading');

  const [rawImages, setRawImages] = useState({
    detailStr: '',
    thumbStr: '',
    galleryObjs: [],
    eagonImg: null,
    itemImages: [],
    itemGalleryImages: [],
    itemDetailImages: [],
    itemInstallationImages: []
  });
  const [brokenImages, setBrokenImages] = useState(new Set());
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [relatedItems, setRelatedItems] = useState([]);
  const [showCartModal, setShowCartModal] = useState(false);

  const [selectedOption, setSelectedOption] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [detailImagesList, setDetailImagesList] = useState([]);
  const [isGalleryLightboxOpen, setIsGalleryLightboxOpen] = useState(false);

  // Fetch product detail images from database or default catalogs (deduplicated by product identity)
  useEffect(() => {
    let isCancelled = false;
    if (item) {
      getProductDetailImages(item.product_id || item.id, item.code, item)
        .then((imgs) => {
          if (!isCancelled) {
            setDetailImagesList(imgs || []);
          }
        })
        .catch((err) => {
          console.warn('[MaterialDetail] Failed to load detail images:', err);
        });
    } else {
      setDetailImagesList([]);
    }
    return () => {
      isCancelled = true;
    };
  }, [item?.product_id, item?.id, item?.code]);

  // Sync state if navigating directly between products
  useEffect(() => {
    const nextInitial = location.state?.initialProduct || getCachedProduct(rawId);
    if (nextInitial) {
      setItem(enrichProduct(nextInitial));
      setLoading(false);
      setFetchStatus('success');
      setError(null);
    }
  }, [rawId, location.state]);

  useEffect(() => {
    if (item && item.sizeOptions && item.sizeOptions.length > 0) {
      setSelectedOption(item.sizeOptions[0]);
    } else {
      setSelectedOption(null);
    }
  }, [item?.id, item?.code]);

  // Scroll to top on id change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  const handleImageError = (brokenSrc) => {
    if (!brokenSrc || typeof brokenSrc !== 'string') return;
    let cleanSrc = brokenSrc.split('?')[0].trim();
    try {
      while (cleanSrc.includes('%')) {
        const prev = cleanSrc;
        cleanSrc = decodeURIComponent(cleanSrc);
        if (cleanSrc === prev) break;
      }
    } catch {
      // ignore
    }

    if (cleanSrc.includes('no-image.svg') || cleanSrc.includes('deco_tile.png')) return;

    setBrokenImages(prev => {
      if (prev.has(cleanSrc) || prev.has(brokenSrc)) return prev;
      const next = new Set(prev);
      next.add(cleanSrc);
      next.add(brokenSrc);
      return next;
    });
  };

  // 1. Fetch Product Detail (Fast lookup + SWR revalidation with 5s watchdog to eliminate infinite loading)
  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let completed = false;
    const watchdog = setTimeout(() => {
      if (disposed || completed) return;
      controller.abort();
      if (!item) {
        setItem(null);
        setFetchStatus('timeout');
        setError('상품 조회 시간이 초과되었습니다. 다시 시도해 주세요.');
        setLoading(false);
      }
    }, 5000);

    async function fetchMaterialDetail() {
      const routeParam = rawId;
      if (!routeParam) {
        setFetchStatus("notFound");
        setError("상품 식별자가 없습니다.");
        completed = true;
        clearTimeout(watchdog);
        setLoading(false);
        return;
      }

      // If we don't have initial data, show loading state
      if (!item) {
        setLoading(true);
        setError(null);
        setFetchStatus('loading');
      }

      try {
        const fetchedItem = await fetchProductDetailBySlugOrId(routeParam, controller.signal, { forceRefresh: retryKey > 0 || isPrivilegedViewer });

        if (controller.signal.aborted || disposed) return;

        if (fetchedItem) {
          if (fetchedItem.__inactive) {
            setItem(null);
            setFetchStatus('inactive');
            return;
          }
          const enriched = enrichProduct(fetchedItem);
          setItem(enriched);
          setFetchStatus('success');
          setError(null);
        } else {
          setItem(null);
          setFetchStatus("notFound");
          setError("상품 정보를 불러오지 못했습니다. 요청하신 상품이 존재하지 않거나 삭제되었을 수 있습니다.");
        }
      } catch (err) {
        if (disposed || controller.signal.aborted || err.name === 'AbortError' || err.message === 'aborted') {
          return;
        }
        console.error("[MaterialDetail] 상품 조회 실패:", err);
        // Only set error state if we didn't already have initial data to display
        if (!item) {
          setItem(null);
          setFetchStatus(err.name === "TimeoutError" ? "timeout" : "error");
          setError(
            err instanceof Error
              ? err.message
              : '상품 정보를 불러오지 못했습니다.'
          );
        }
      } finally {
        completed = true;
        clearTimeout(watchdog);
        if (!disposed && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchMaterialDetail();

    return () => {
      disposed = true;
      clearTimeout(watchdog);
      controller.abort();
    };
  }, [rawId, retryKey, isPrivilegedViewer]);

  // 2. Load Gallery Images
  useEffect(() => {
    if (!item) return;

    let alive = true;

    async function loadImages() {
      try {
        await getLocalImageManifestData();
        const detailStr = await getDetailImage(item);
        const thumbStr = await getThumbnailImage(item);
        const galleryObjs = await getValidGalleryImages(item);
        let eagonImg = null;

        if (item.brand === '이건' || item.brand === '이건마루' || isEagonProduct(item)) {
          eagonImg = resolveMaterialImageWithEagon(item);
        }

        if (!alive) return;

        setRawImages({
          detailStr: detailStr || '',
          thumbStr: thumbStr || '',
          galleryObjs: galleryObjs || [],
          eagonImg,
          itemImages: item.images || [],
          itemGalleryImages: item.galleryImages || [],
          itemDetailImages: item.detailImages || [],
          itemInstallationImages: item.installationImages || []
        });
        setBrokenImages(new Set());
        setSelectedImageIndex(0);
      } catch (imgErr) {
        console.warn("[MaterialDetail] Non-critical image loading error:", imgErr);
      }
    }
    loadImages();

    return () => { alive = false; };
  }, [item?.id, item?.code]);

  // Generate finalized deduplicated images array
  const galleryCandidates = useMemo(() => {
    if (!item) return ["/images/no-image.svg"];

    const candidates = [];

    const primaryUrl = getProductImageUrl(item);
    if (primaryUrl && primaryUrl !== '/images/no-image.svg') {
      candidates.push(primaryUrl);
    }

    // 1) 대표 제품 이미지 (mainImage, image, thumbnail, thumbnailImage, etc.)
    if (item.brand === '이건' && rawImages.eagonImg) {
      candidates.push(rawImages.eagonImg);
    }
    if (rawImages.detailStr) candidates.push(rawImages.detailStr);
    if (rawImages.thumbStr) candidates.push(rawImages.thumbStr);
    if (item.mainImage) candidates.push(item.mainImage);
    if (item.image) candidates.push(item.image);
    if (item.thumbnail) candidates.push(item.thumbnail);
    if (item.thumbnailImage) candidates.push(item.thumbnailImage);

    // 2) 추가 질감/패턴 이미지 (images)
    if (Array.isArray(item.images)) {
      candidates.push(...item.images);
    }

    // 3) 2x2 또는 4칸 패턴 이미지 (galleryImages, detailImages)
    if (Array.isArray(rawImages.galleryObjs)) {
      rawImages.galleryObjs.forEach(go => {
        if (go) {
          const imgPath = go.detail || go.thumbnail;
          if (imgPath) candidates.push(imgPath);
        }
      });
    }
    if (Array.isArray(item.galleryImages)) {
      candidates.push(...item.galleryImages);
    }
    if (Array.isArray(item.detailImages)) {
      candidates.push(...item.detailImages);
    }

    // 4) 시공 이미지 (installationImages)
    if (Array.isArray(item.installationImages)) {
      candidates.push(...item.installationImages);
    }

    // 5) DB/Fallback 상세 이미지 목록 (detailImagesList)
    if (Array.isArray(detailImagesList) && detailImagesList.length > 0) {
      detailImagesList.forEach(img => {
        const u = typeof img === 'string' ? img : (img.url || img.image_url);
        if (u && !u.includes('/catalogs/kcc-sensetile-trendy/')) {
          candidates.push(u);
        }
      });
    }

    const cleanCandidates = candidates.map(c => {
      if (!c || typeof c !== 'string') return '';
      let str = c.trim();
      try {
        while (str.includes('%')) {
          const prev = str;
          str = decodeURIComponent(str);
          if (str === prev) break;
        }
      } catch {
        // ignore
      }
      return str;
    }).filter(Boolean);

    // Deduplicate
    const uniqueList = getUniqueProductImages(cleanCandidates);

    // Filter out broken images and default placeholders
    const filteredList = uniqueList.filter(src => {
      if (!src || typeof src !== 'string') return false;
      const clean = src.split('?')[0].trim();
      if (brokenImages.has(clean) || brokenImages.has(src)) return false;
      const norm = src.toLowerCase();
      return !norm.includes('no-image.svg') && !norm.includes('deco_tile.png') && !norm.includes('material-placeholder.jpg');
    });

    if (filteredList.length > 0) {
      return sortProductImagesByType(filteredList, item?.code || item?.product_code || item?.name);
    }

    // Fallback: Show a single valid placeholder or default
    const firstValid = uniqueList.find(src => {
      if (!src || typeof src !== 'string') return false;
      const clean = src.split('?')[0].trim();
      return !brokenImages.has(clean) && !brokenImages.has(src);
    });

    return [firstValid || "/images/no-image.svg"];
  }, [item, rawImages, brokenImages, detailImagesList]);

  const [galleryCases, setGalleryCases] = useState([]);
  const sitePhotos = useMemo(() => {
    const collectPhotos = (cases, material) => cases.flatMap(entry => {
    if (!isCaseForMaterial(entry, material)) return [];
    const photos = getMaterialCasePhotos(entry, material.code || material.product_code);
    const summary = String(entry.material_summary || "");
    if (/[+&／]|\s\/\s|\n/.test(summary) || splitCaseMaterials(summary).length > 1) {
      return photos.filter(url => /\/images\/case-media\//i.test(url) ||
        photos.length < getCasePhotos(entry).length);
    }
    return photos;
  });
    return new Set(collectPhotos(galleryCases, item));
  }, [galleryCases, item]);

  const productImages = useMemo(
    () => {
      const unique = uniqueGallery(galleryCandidates, galleryIdentities);
      const images = addDecoGrid(item, unique, decoGrids, brokenImages, id);
      const previews = item?.category === "마루" ? maruGrids : carpetGrids;
      const views = addCarpetViews(item, images, previews, brokenImages, id);
      const base = scenesLast(views, detailImagesList, item?.installationImages, galleryIdentities);
      const extra = [...sitePhotos].filter(url => !brokenImages.has(url) && !brokenImages.has(url.split("?")[0]));
      if (!extra.length) return base;
      return uniqueGallery([...base.filter(url => url && url !== "/images/no-image.svg" && !url.includes("deco_tile.png")), ...extra], galleryIdentities);
    },
    [galleryCandidates, detailImagesList, item, brokenImages, id, sitePhotos]
  );

  // Filter detailImagesList to only show supplementary detail images that aren't already displayed in the top gallery
  const supplementaryDetailImages = useMemo(() => {
    const galleryKeys = new Set((galleryCandidates || []).flatMap(p => {
      const norm = normalizeImagePath(p);
      const filename = norm.split('/').pop() || '';
      const baseFilename = filename.replace(/_\d+(\.[a-z0-9]+)$/i, '$1');
      return [norm, filename, baseFilename];
    }));

    return (detailImagesList || []).filter(img => {
      const url = typeof img === 'string' ? img : (img.url || img.image_url);
      if (!url) return false;
      if (url.includes('/catalogs/kcc-sensetile-trendy/')) return false;
      const norm = normalizeImagePath(url);
      const filename = norm.split('/').pop() || '';
      const baseFilename = filename.replace(/_\d+(\.[a-z0-9]+)$/i, '$1');

      if (galleryKeys.has(norm) || galleryKeys.has(filename) || galleryKeys.has(baseFilename)) {
        return false;
      }
      return true;
    });
  }, [detailImagesList, galleryCandidates]);

  useEffect(() => {
    setSelectedImageIndex(0);
  }, [item?.id, item?.code]);

  useEffect(() => {
    if (
      productImages.length === 0 ||
      selectedImageIndex >= productImages.length
    ) {
      setSelectedImageIndex(0);
    }
  }, [productImages.length, selectedImageIndex]);

  // 2.5 Load Eagon Sibling Products for instant spec switching
  const [eagonSiblingSpecs, setEagonSiblingSpecs] = useState([]);

  useEffect(() => {
    if (!item || !isEagonProduct(item)) {
      setEagonSiblingSpecs([]);
      return;
    }

    import("../../data/materials.db.js").then(mod => {
      const list = mod.materials || mod.default || [];
      const siblings = getEagonSiblingProducts(item, list);
      setEagonSiblingSpecs(siblings);
    }).catch(err => {
      console.warn("Could not load eagon sibling products", err);
    });
  }, [item?.id, item?.code, item?.name, item?.line]);

  // 3. Fetch Related Products (Non-blocking background call)
  useEffect(() => {
    if (!item) return;

    let active = true;

    async function fetchRelated() {
      // Defer related fetch so main hero image and viewport render first without interruption
      await new Promise(r => setTimeout(r, 80));
      if (!active) return;

      const getScore = (p) => {
        const pBrand = p.brand || "";
        const pLine = p.line || "";
        const itemBrand = item.brand || "";
        const itemLine = item.line || "";
        const itemCategory = item.category || "";
        const isKcc = (pBrand || "").toUpperCase().includes("KCC") || (p.brands?.name || "").toUpperCase().includes("KCC");
        const isLx = (pBrand || "").toUpperCase().includes("LX") || (pBrand || "").toUpperCase().includes("LG") || (p.brands?.name || "").toUpperCase().includes("LX");

        // 1. 데코타일: 재영 제품은 재영 라인업/규격 우선 추천, 그 외 KCC 관련 제품 우선 추천
        if (itemCategory === '데코타일' || (!itemCategory && (item.shape || isKcc || itemBrand === '동신' || itemBrand === '재영'))) {
          const itemSpec = String(item.specs?.size || item.spec || item.size_text || item.shape || '');
          const pSpec = String(p.size || p.size_text || p.spec || '');
          const sameSpec = itemSpec && pSpec && (
            (itemSpec.includes('457') && pSpec.includes('457')) ||
            (itemSpec.includes('600') && pSpec.includes('600')) ||
            (itemSpec.includes('180') && pSpec.includes('180')) ||
            (itemSpec.includes('184') && pSpec.includes('184'))
          );

          if (itemBrand === '재영') {
            if (pBrand === '재영') {
              if (pLine === itemLine) return 100;
              return sameSpec ? 90 : 80;
            }
            if (isKcc) return sameSpec ? 60 : 50;
            return 20;
          }

          if (itemBrand === '녹수' || itemBrand.includes('녹수') || isNoxProduct(item)) {
            if (pBrand.includes('녹수') || isNoxProduct(p)) {
              if (pLine === itemLine) return 100;
              return sameSpec ? 90 : 80;
            }
            if (isKcc) return sameSpec ? 60 : 50;
            return 20;
          }

          if (isKcc) {
            let baseScore = 75;
            if (pLine.includes('트랜디') || p.name.includes('트랜디')) baseScore = 90;
            else if (pLine.includes('프로') || p.name.includes('프로')) baseScore = 85;
            else if (pLine.includes('센스레이') || p.name.includes('센스레이')) baseScore = 80;
            return sameSpec ? baseScore + 10 : baseScore;
          }

          if (pBrand === itemBrand) {
            if (pLine === itemLine) return 70;
            return sameSpec ? 60 : 40;
          }
          return 10;
        }

        // 2. 장판: LX하우시스 관련 제품 최우선 추천 (동일/유사 두께 관련성 고려)
        if (itemCategory === '장판') {
          const itemT = String(item.thickness || item.specs?.thickness || '').replace(/[^0-9.]/g, '');
          const pT = String(p.thickness || p.size || '').replace(/[^0-9.]/g, '');
          const sameThickness = itemT && pT && itemT === pT;

          if (isLx) {
            let baseScore = 75;
            if (pLine.includes('뉴청맥') || p.name.includes('뉴청맥')) baseScore = 90;
            else if (pLine.includes('자연애') || p.name.includes('자연애')) baseScore = 85;
            else if (pLine.includes('사랑애') || p.name.includes('사랑애')) baseScore = 80;
            else if (pLine.includes('소리잠') || p.name.includes('소리잠')) baseScore = 78;
            else if (pLine.includes('엑스컴포트') || p.name.includes('엑스컴포트')) baseScore = 76;
            return sameThickness ? baseScore + 10 : baseScore;
          }

          if (pBrand === itemBrand) {
            return sameThickness ? 70 : 40;
          }
          return 10;
        }

        // 3. 마루/벽지/기타: 동일 브랜드 및 라인업 우선
        if (pBrand === itemBrand) {
          if (itemBrand === '이건') {
            const pClass = getEagonClassification(pLine);
            const itemClass = getEagonClassification(itemLine);
            if (pClass === itemClass) return 80;
          }
          if (pLine === itemLine) return 70;
          return 40;
        }

        return 10;
      };

      try {
        if (supabase) {
          const queryCols = 'id, slug, name, product_code, price, thickness, size_text, unit, image_url, description, categories ( id, name ), brands ( id, name )';
          let data = [];
          if (item.brand === '이건') {
            const res = await supabase
              .from('products')
              .select(queryCols)
              .eq('brand_id', 12)
              .neq('product_code', item.code)
              .limit(8);
            if (res.data) {
              data = res.data;
            }
          } else {
            // 카테고리별 주력 브랜드 쿼리 (데코타일: KCC, 장판: LX)
            const isJangpan = item.category === '장판';
            const priorityBrandFilter = isJangpan ? [2, 3] : [1, 22]; // LX or KCC
            const [prioRes, catRes] = await Promise.all([
              supabase
                .from('products')
                .select(queryCols)
                .eq('category_id', item.category_id || (isJangpan ? 2 : 1))
                .in('brand_id', priorityBrandFilter)
                .neq('product_code', item.code)
                .limit(8),
              supabase
                .from('products')
                .select(queryCols)
                .eq('category_id', item.category_id || (isJangpan ? 2 : 1))
                .neq('product_code', item.code)
                .limit(8)
            ]);

            const combinedMap = new Map();
            if (prioRes.data) {
              prioRes.data.forEach(p => combinedMap.set(p.product_code || p.id, p));
            }
            if (catRes.data) {
              catRes.data.forEach(p => combinedMap.set(p.product_code || p.id, p));
            }
            data = Array.from(combinedMap.values());
          }
          
          if (data && data.length > 0 && active) {
            const mappedList = data.map(p => {
              const mapped = {
                id: p.slug || String(p.id),
                code: p.product_code || "",
                name: p.name || "",
                brand: p.brands?.name || p.brand || "",
                category: p.categories?.name || p.category || "",
                line: p.description || p.line || "",
                price: p.price || 0,
                size: p.size_text || ""
              };
              normalizeProductDetails(mapped);
              mapped.thumbnail = resolveMaterialImageWithEagon(mapped);
              return {
                item: mapped,
                score: getScore(mapped)
              };
            });

            mappedList.sort((a, b) => b.score - a.score);
            const top4 = mappedList.slice(0, 4).map(x => x.item);
            setRelatedItems(top4);
            return;
          }
        }
      } catch (err) {
        console.warn("Supabase related fetch failed, using memory cache fallback.", err);
      }

      // Fast in-memory cache fallback to avoid freezing main thread
      if (productDetailMemoryCache.size > 1 && active) {
        const cachedCandidates = [];
        const isJangpan = item.category === '장판';
        for (const entry of productDetailMemoryCache.values()) {
          const m = entry.data;
          if (m && m.code !== item.code && m.id !== item.id && (m.category === item.category || m.brand === item.brand)) {
            const brandStr = (m.brand || '').toUpperCase();
            // 장판이면 LX 우선, 데코타일이면 KCC 우선 배치
            if (isJangpan && (brandStr.includes('LX') || brandStr.includes('LG'))) {
              cachedCandidates.unshift(m);
            } else if (!isJangpan && brandStr.includes('KCC')) {
              cachedCandidates.unshift(m);
            } else {
              cachedCandidates.push(m);
            }
            if (cachedCandidates.length >= 6) break;
          }
        }
        if (cachedCandidates.length > 0 && active) {
          setRelatedItems(cachedCandidates.slice(0, 4));
          return;
        }
      }
    }

    fetchRelated();

    return () => { active = false; };
  }, [item?.id, item?.code]);

  if (loading && !item) {
    return (
      <MainLayout className="product-detail-page">
        <div className="showroom-detail-bg">
          <div className="container mat-detail-container" style={{ padding: '40px 0' }}>
            <div style={{ width: '130px', height: '38px', borderRadius: '20px', background: '#e2e8f0', marginBottom: '24px', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
            <div className="showroom-split-row">
              <div className="showroom-visuals">
                <div style={{ width: '100%', height: '420px', borderRadius: '12px', background: '#f1f5f9', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
              </div>
              <div className="showroom-meta-data" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ width: '140px', height: '24px', borderRadius: '4px', background: '#e2e8f0', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
                <div style={{ width: '70%', height: '36px', borderRadius: '6px', background: '#e2e8f0', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
                <div style={{ width: '40%', height: '20px', borderRadius: '4px', background: '#e2e8f0', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
                <div style={{ width: '100%', height: '90px', borderRadius: '8px', background: '#f1f5f9', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
                <div style={{ width: '100%', height: '140px', borderRadius: '8px', background: '#f1f5f9', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
                <div style={{ width: '100%', height: '54px', borderRadius: '8px', background: '#e2e8f0', animation: 'skeleton-pulse 1.5s ease-in-out infinite' }} />
              </div>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (fetchStatus === 'inactive') {
    return (
      <MainLayout>
        <SEO 
          title="상품 정보 | 동경바닥재"
          description="현재 일시적으로 판매를 중단한 상품입니다."
          noindex={true}
          canonical="https://dkfloor.co.kr/materials"
        />
        <div className="container" style={{ padding: "120px 0", textAlign: "center", color: "#6B6B6B" }}>
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>📦</div>
          <h2 style={{ fontSize: "22px", color: "#2D2D2D", fontWeight: 700 }}>현재 일시적으로 판매를 중단한 상품입니다.</h2>
          <p style={{ marginTop: "12px", color: "#6B7280", fontSize: "15px" }}>
            해당 상품은 현재 판매가 중단되었거나 삭제되었습니다.<br />
            자재찾기에서 다양한 바닥재 및 벽지 상품을 확인해보세요.
          </p>
          <div style={{ marginTop: "32px", display: "flex", gap: "12px", justifyContent: "center" }}>
            <button 
              className="btn-showroom-dark" 
              onClick={() => navigate("/materials")} 
              style={{ padding: '14px 32px', borderRadius: '25px', backgroundColor: '#111827', color: '#ffffff', cursor: 'pointer', border: 'none', fontWeight: 600, fontSize: '15px' }}
            >
              자재찾기로 돌아가기
            </button>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (error || fetchStatus === 'notFound' || fetchStatus === 'timeout' || fetchStatus === 'error') {
    return (
      <MainLayout>
        {fetchStatus === 'notFound' && <SEO title="상품을 찾을 수 없습니다 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/materials" />}
        <div className="container" style={{ padding: "120px 0", textAlign: "center", color: "#6B6B6B" }}>
          <h2 style={{ fontSize: "22px", color: "#2D2D2D", fontWeight: 600 }}>상품 정보를 불러오지 못했습니다.</h2>
          <p style={{ marginTop: "12px", color: "#8E8E93" }}>{error || "상품 정보를 불러오는 중 문제가 발생했습니다."}</p>
          <div style={{ marginTop: "32px", display: "flex", gap: "12px", justifyContent: "center" }}>
            <button 
              className="btn-showroom-dark" 
              onClick={() => {
                setError(null);
                setFetchStatus('loading');
                setRetryKey(k => k + 1);
              }} 
              style={{ padding: '12px 28px', borderRadius: '25px', cursor: 'pointer' }}
            >
              다시 시도
            </button>
            <button 
              className="btn-showroom-dark" 
              onClick={() => navigate("/materials")} 
              style={{ padding: '12px 28px', borderRadius: '25px', backgroundColor: '#555', cursor: 'pointer' }}
            >
              자재찾기로 돌아가기
            </button>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!item) {
    return (
      <MainLayout>
        <div className="container" style={{ padding: "120px 0", textAlign: "center", color: "#6B6B6B" }}>
          <h2 style={{ fontSize: "22px", color: "#2D2D2D", fontWeight: 600 }}>상품을 찾을 수 없습니다.</h2>
          <p style={{ marginTop: "12px", color: "#8E8E93" }}>존재하지 않거나 삭제된 상품입니다.</p>
          <div style={{ marginTop: "32px", display: "flex", gap: "12px", justifyContent: "center" }}>
            <button 
              className="btn-showroom-dark" 
              onClick={() => navigate("/materials")} 
              style={{ padding: '12px 28px', borderRadius: '25px', backgroundColor: '#555', cursor: 'pointer' }}
            >
              자재목록으로 돌아가기
            </button>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (HIDE_SUB_MATERIALS && isSubMaterialCategory(item)) {
    return (
      <MainLayout>
        <SEO 
          title="상품 정보 | 동경바닥재"
          description="현재 일시적으로 판매를 중단한 상품입니다."
          noindex={true}
          canonical="https://dkfloor.co.kr/materials"
        />
        <div className="container" style={{ padding: "120px 0", textAlign: "center", color: "#6B6B6B" }}>
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>📦</div>
          <h2 style={{ fontSize: "22px", color: "#2D2D2D", fontWeight: 700 }}>현재 일시적으로 판매를 중단한 상품입니다.</h2>
          <p style={{ marginTop: "12px", color: "#6B7280", fontSize: "15px" }}>
            해당 상품은 현재 판매가 중단되었습니다.<br />
            자재찾기에서 다양한 바닥재 및 벽지 상품을 확인해보세요.
          </p>
          <div style={{ marginTop: "32px", display: "flex", gap: "12px", justifyContent: "center" }}>
            <button 
              className="btn-showroom-dark" 
              onClick={() => navigate("/materials")} 
              style={{ padding: '14px 32px', borderRadius: '25px', backgroundColor: '#111827', color: '#ffffff', cursor: 'pointer', border: 'none', fontWeight: 600, fontSize: '15px' }}
            >
              자재찾기로 돌아가기
            </button>
          </div>
        </div>
      </MainLayout>
    );
  }

  // Auto-fill and Redirection Handler to 견적문의
  const handleEstimate = () => {
    const finalQty = Math.max(1, parseInt(qty, 10) || 1);
    const imgPath = getMaterialImagePath(item) || productImages[0] || "/images/no-image.svg";

    // 1. Add item to cart
    addToCart({
      id: selectedOption ? `${item.id}-${selectedOption.label}` : item.id,
      product_id: item.id,
      productId: item.id,
      code: item.code,
      name: displayName,
      brand: item.brand,
      thickness: item.thickness || (item.specs?.thickness) || "",
      category: item.category,
      line: item.line || "",
      spec: selectedOption ? selectedOption.spec : (item.specs?.size || item.spec || "표준규격"),
      specs: selectedOption ? {
        thickness: selectedOption.thickness,
        size: selectedOption.spec,
        packing: selectedOption.package || ""
      } : (item.specs || null),
      packing: selectedOption ? (selectedOption.package || "") : (item.specs?.packing || "1박스 단위 판매"),
      price: item.price || 0,
      thumbnail: imgPath,
      image: imgPath,
      quantity: finalQty,
      selectedSize: selectedOption ? selectedOption.label : undefined
    });

    // 2. Navigate with state to inquiry form
    navigate("/estimate/request", {
      state: {
        fromProduct: true,
        materialId: item.id,
        selectedProduct: {
          id: selectedOption ? `${item.id}-${selectedOption.label}` : item.id,
          product_id: item.id,
          productId: item.id,
          brand: item.brand,
          name: displayName,
          code: item.code,
          category: item.category,
          line: item.line || "",
          spec: selectedOption ? selectedOption.spec : (item.specs?.size || item.spec || "표준규격"),
          specs: selectedOption ? {
            thickness: selectedOption.thickness,
            size: selectedOption.spec,
            packing: selectedOption.package || ""
          } : (item.specs || null),
          thickness: item.thickness || (item.specs?.thickness) || "",
          quantity: finalQty,
          thumbnail: imgPath,
          image: imgPath,
          selectedSize: selectedOption ? selectedOption.label : undefined
        }
      }
    });
  };

  // Compute standard display name for product details
  const displayName = (() => {
    if (!item) return "";
    return formatProductTitle(item);
  })();

  const uniSpec = getUniCatalogSpec(item);
  const currentSpec = selectedOption ? selectedOption.spec : (item.specs?.size || item.spec || "");
  const currentPacking = selectedOption ? (selectedOption.package || "1박스 단위 판매") : (item.specs?.packing || "1박스 단위 판매");

  const handleAddToCart = () => {
    if (isSoldOut) {
      alert("현재 본 제품은 제조사/공급사 사정으로 일시 품절되었습니다. 견적문의를 이용해 주시기 바랍니다.");
      return;
    }
    let itemPrice = isDirectPricingCategory(item) ? item.price : 0;
    if (typeof itemPrice === 'string') {
      itemPrice = parseInt(itemPrice.replace(/[^0-9]/g, ""), 10) || 0;
    } else if (typeof itemPrice === 'number') {
      itemPrice = Math.max(0, itemPrice);
    } else {
      itemPrice = 0;
    }

    if (itemPrice <= 0) {
      alert("가격 확인이 필요한 자재입니다. 견적 요청을 이용해 주세요.");
      return;
    }

    const finalQty = Math.max(1, parseInt(qty, 10) || 1);
    const imgPath = getMaterialImagePath(item);
    const cartPayload = {
      id: selectedOption ? `${item.id}-${selectedOption.label}` : item.id,
      product_id: item.id,
      productId: item.id,
      thumbnail: imgPath,
      image: imgPath,
      imageUrl: imgPath,
      brand: getComputedBrand(item),
      thickness: item.thickness || (item.specs?.thickness) || "",
      category: item.category,
      line: item.line || "",
      name: displayName,
      product_name: displayName,
      productName: displayName,
      code: item.code,
      product_code: item.code,
      productCode: item.code,
      spec: selectedOption ? selectedOption.spec : (item.specs?.size || item.spec || "표준규격"),
      specs: selectedOption ? {
        thickness: selectedOption.thickness,
        size: selectedOption.spec,
        packing: selectedOption.package || ""
      } : (item.specs || null),
      packing: selectedOption ? (selectedOption.package || "") : (item.specs?.packing || "1박스 단위 판매"),
      price: itemPrice,
      unit_price: itemPrice,
      unitPrice: itemPrice,
      unit: getProductUnit(item),
      quantity: finalQty,
      amount: itemPrice * finalQty,
      subtotal: itemPrice * finalQty,
      selectedOption: selectedOption ? selectedOption.label : undefined,
      selectedOptions: selectedOption ? [selectedOption.label] : [],
      selectedSize: selectedOption ? selectedOption.label : undefined
    };

    addToCart(cartPayload);
    setShowCartModal(true);
  };

  const handleInstallationConsult = () => {
    const itemUnitPrice =
      typeof item?.price === 'number'
        ? item.price
        : (parseInt(String(item?.price || 0).replace(/[^0-9]/g, ""), 10) || 0);
    setIsSubmitting(true);
    try {
      navigate(`/estimate/request?materialId=${encodeURIComponent(item.id)}`, {
        state: {
          fromProduct: true,
          materialId: item.id,
          selectedMaterial: {
            id: item.id,
            code: item.code,
            name: displayName,
            brand: getComputedBrand(item),
            category: item.category,
            line: item.line || '',
            spec: selectedOption ? selectedOption.spec : (item.specs?.size || item.spec || ''),
            thickness: item.thickness || (item.specs?.thickness) || '',
            price: itemUnitPrice,
            unit: getProductUnit(item),
            thumbnail: getMaterialImagePath(item)
          },
          selectedSize: selectedOption ? selectedOption.label : undefined
        }
      });
    } catch (err) {
      console.error("Navigation error:", err);
      alert("견적 화면 이동 중 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDirectBuy = () => {
    if (isSoldOut) {
      alert("현재 본 제품은 제조사/공급사 사정으로 일시 품절되었습니다. 견적문의를 이용해 주시기 바랍니다.");
      return;
    }
    let itemPrice = isDirectPricingCategory(item) ? item.price : 0;
    if (typeof itemPrice === 'string') {
      itemPrice = parseInt(itemPrice.replace(/[^0-9]/g, ""), 10) || 0;
    } else if (typeof itemPrice === 'number') {
      itemPrice = Math.max(0, itemPrice);
    } else {
      itemPrice = 0;
    }

    if (itemPrice <= 0) {
      alert("가격 확인이 필요한 자재입니다. 견적 요청을 이용해 주세요.");
      return;
    }

    const finalQty = Math.max(1, parseInt(qty, 10) || 1);
    const imgPath = getMaterialImagePath(item);
    const directOrderItem = {
      id: selectedOption ? `${item.id}-${selectedOption.label}` : item.id,
      product_id: item.id,
      productId: item.id,
      thumbnail: imgPath,
      image: imgPath,
      imageUrl: imgPath,
      brand: getComputedBrand(item),
      thickness: item.thickness || (item.specs?.thickness) || "",
      category: item.category,
      line: item.line || "",
      name: displayName,
      product_name: displayName,
      productName: displayName,
      code: item.code,
      product_code: item.code,
      productCode: item.code,
      spec: selectedOption ? selectedOption.spec : (item.specs?.size || item.spec || "표준규격"),
      specs: selectedOption ? {
        thickness: selectedOption.thickness,
        size: selectedOption.spec,
        packing: selectedOption.package || ""
      } : (item.specs || null),
      packing: selectedOption ? (selectedOption.package || "") : (item.specs?.packing || "1박스 단위 판매"),
      price: itemPrice,
      unit_price: itemPrice,
      unitPrice: itemPrice,
      unit: getProductUnit(item),
      quantity: finalQty,
      amount: itemPrice * finalQty,
      subtotal: itemPrice * finalQty,
      selectedOption: selectedOption ? selectedOption.label : undefined,
      selectedOptions: selectedOption ? [selectedOption.label] : [],
      selectedSize: selectedOption ? selectedOption.label : undefined
    };

    setPendingDirectOrder(directOrderItem);
    try {
      localStorage.setItem('buyNowItem', JSON.stringify(directOrderItem));
    } catch (e) {
      console.error('Failed to save buyNowItem to localStorage', e);
    }

    navigate("/checkout", { 
      state: { 
        purchaseMode: "buyNow", 
        isDirect: true, 
        directOrderItem,
        buyNowItem: directOrderItem
      } 
    });
  };

  const handleBack = () => {
    const lastUrl = sessionStorage.getItem("materialsLastUrl");
    if (lastUrl) {
      navigate(lastUrl);
    } else {
      navigate("/materials");
    }
  };

  // Default features list if empty in DB
  const defaultFeatures = [
    "고급 특수 표면 코팅 공법 적용으로 탁월한 내마모성 및 찍힘 방지 기술",
    "생활 방수 및 오염 방지 가공 처리로 편리하고 수월한 일상 청소 및 유지 관리",
    "친환경 HB마크 최우수 및 환경부 인증 마크 획득 완료된 건강 안심 자재",
    "천연 우드 및 스톤 텍스처를 자연스럽게 묘사하여 한층 감각적인 공간 연출 가능"
  ];

  // Default spaces if empty
  const defaultSpaces = ["아파트 거실/주방", "상업용 쇼룸 및 카페", "오피스/공용 사무실", "원룸 및 오피스텔 단지", "학원 및 교육 공간", "의료/케어 기관"];

  const displayFeatures = item.features && item.features.length > 0 ? item.features : defaultFeatures;
  const displaySpaces = item.recommendedSpaces && item.recommendedSpaces.length > 0 ? item.recommendedSpaces : defaultSpaces;

  const eagonInfo = item?.brand === '이건' ? getEagonInfo(item.line) : null;
  const isKccTrendy = isKccTrendyProduct(item);
  const kccTrendyInfo = isKccTrendy ? getKccTrendyInfo(item) : null;
  const isDongshinDeco = isDongshinDecoProduct(item);
  const dongshinInfo = isDongshinDeco ? getDongshinDetailInfo(item) : null;
  const isJaeyoungDeco = isJaeyoungDecoProduct(item);
  const jaeyoungInfo = isJaeyoungDeco ? getJaeyoungDetailInfo(item) : null;
  const isNox = isNoxProduct(item);
  const noxInfo = isNox ? getNoxDetailInfo(item) : null;

  const spaceExamples = (() => {
    if (!item) return [];
    if ((item.brand === '이건' || item.brand === '이건마루' || isEagonProduct(item)) && eagonInfo) {
      const mainImage = resolveEagonProductImage(item);
      
      // Get other images from the same Eagon product line folder in the manifest
      const folder = getEagonImageFolder(item.line);
      let lineImages = [];
      if (folder) {
        const manifestList = cachedImageManifest || [];
        lineImages = manifestList
          .filter(img => 
            img &&
            (img.brand === '이건' || img.brand === '이건마루') && 
            img.series &&
            img.series.replace(/\\/g, '/').replace(/\s+/g, '').toLowerCase() === folder.replace(/\s+/g, '').toLowerCase() &&
            img.fullPublicPath !== mainImage
          )
          .map(img => img.fullPublicPath);
      }
      
      const roomScene = (item.images && item.images.length > 1) ? item.images[1] : (lineImages[0] || "/images/placeholders/material-placeholder.jpg");
      const img1 = mainImage;
      const img2 = roomScene;
      const img3 = (item.images && item.images.length > 2) ? item.images[2] : (lineImages[1] || roomScene);
      
      return eagonInfo.spaceExamples.map((ex, idx) => ({
        title: ex.title,
        subtitle: ex.subtitle,
        image: idx === 0 ? img1 : idx === 1 ? img2 : img3
      }));
    }
    return getVirtualSpaceExamples(item, productImages);
  })();

  const brandName = getComputedBrand(item);
  const targetedSeo = quoteProductSeo(item.id || id);
  const uniSeoName = uniSpec ? `KDF 유니데코 ${uniSpec.line} ${uniSpec.shape} ${item.code}` : null;
  const uniSeoImage = uniSpec ? `https://dkfloor.co.kr/images/catalog/uni/${String(item.code).toLowerCase().replace(/\s+/g,'')}.webp` : null;
  const detailSeoTitle = uniSeoName ? `${uniSeoName} 데코타일 | 동경바닥재` : targetedSeo?.title || dedupeAdjacentSeoText(`${brandName} ${item.line ? `${item.line} ` : ''}${displayName || item.code || ''} ${item.category || '바닥재'} | 동경바닥재`);
  
  const seoSize = selectedOption ? selectedOption.spec : (item.specs?.size || item.spec || "");
  const seoThickness = item.thickness || item.specs?.thickness || "";
  const seoPacking = item.specs?.packing || item.packing || "";
  const seoUnit = getProductUnit(item);
  const seoAdhesive = isDecoTile(item) ? "데코타일 본드" : (item.adhesive || "");

  const detailSeoDescription = uniSpec ? `${uniSeoName} 데코타일 ${uniSpec.thickness}, ${uniSpec.size}, ${uniSpec.packing}, 1박스 ${uniSpec.area}. KDF 2023 카탈로그와 제품 견본을 확인하고 동경바닥재에서 자재 공급·시공 견적을 문의하세요.` : targetedSeo?.description || `${brandName} ${item.category || ''} ${displayName || item.code || ''}. ${seoThickness ? `두께: ${seoThickness}, ` : ''}${seoSize ? `규격: ${seoSize}, ` : ''}${seoPacking ? `포장: ${seoPacking}, ` : ''}${seoUnit ? `단위: ${seoUnit}, ` : ''}${seoAdhesive ? `권장접착제: ${seoAdhesive}. ` : ''}동경바닥재 정품 자재 규격을 확인하고 납품·시공 견적을 문의하세요.`.replace(/\s+/g, ' ').trim();

  const canonicalUrl = `https://dkfloor.co.kr/materials/${encodeURIComponent(seoCanonicalProductId(item.id || id))}`;
  // Do not declare a Product rich result when no public offer/review exists.
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": uniSeoName || displayName || detailSeoTitle,
    "description": detailSeoDescription,
    "url": canonicalUrl,
    "inLanguage": "ko-KR",
    ...(uniSeoImage ? { image: [uniSeoImage] } : {}),
    "about": {
      "@type": "Thing",
      "name": uniSeoName || displayName || detailSeoTitle,
      "identifier": item.code || String(item.id),
      ...(uniSpec ? { description: detailSeoDescription, additionalType: "https://schema.org/Product" } : {})
    }
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "홈",
        "item": "https://dkfloor.co.kr/"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "자재찾기",
        "item": "https://dkfloor.co.kr/materials"
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": item.category || "자재",
        "item": `https://dkfloor.co.kr/materials?category=${encodeURIComponent(item.category || '')}`
      },
      {
        "@type": "ListItem",
        "position": 4,
        "name": displayName || item.code,
        "item": canonicalUrl
      }
    ]
  };

  return (
    <MainLayout className="product-detail-page">
      <SEO 
        title={detailSeoTitle}
        description={detailSeoDescription}
        canonical={canonicalUrl}
        ogImage={uniSeoImage || productImages[0] || item.thumbnail}
        ogType="product"
        jsonLd={[productJsonLd, breadcrumbJsonLd]}
      />
      <div className="showroom-detail-bg">
        <div className="container mat-detail-container">
          
          {/* Back Navigation Button */}
          <button className="btn-showroom-back" onClick={handleBack}>
            <ArrowLeft size={16} /> 자재 목록으로
          </button>
          {targetedSeo && <p><a href="/guide/commercial-flooring">사무실 데코타일 선택·수량 가이드</a></p>}
          {uniSpec && <p><a href="/samplebooks?bookId=kdf-unideco-2023">KDF 유니데코 2023 샘플북</a> · <a href="/knowledge/brands/b-356eba741f692920">유니데코 제품·규격 정보</a></p>}

          {/* ==========================================
             1. Main Detail Product Row
             ========================================== */}
          <div className="showroom-split-row">
            
            {/* Left Column: Big Images & Thumbnails */}
            <div className="showroom-visuals">
              <div 
                className="showroom-main-frame" 
                style={{ position: 'relative', cursor: 'zoom-in' }}
                onClick={() => {
                  if (productImages[selectedImageIndex] && productImages[selectedImageIndex] !== "/images/no-image.svg") {
                    setIsGalleryLightboxOpen(true);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label="메인 이미지 크게 보기"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    setIsGalleryLightboxOpen(true);
                  }
                }}
              >
                {productImages[selectedImageIndex] && productImages[selectedImageIndex] !== "/images/no-image.svg" && !productImages[selectedImageIndex].includes("deco_tile.png") ? (
                  <>
                    <img 
                      src={productImages[selectedImageIndex]} 
                      alt={uniSpec ? `${uniSeoName} 데코타일 ${uniSpec.size}${sitePhotos.has(productImages[selectedImageIndex]) ? " 실제 시공사진" : selectedImageIndex===0 ? " 원본 카탈로그 견본" : previewLabel(productImages[selectedImageIndex])}` : `${item.brand ? `${item.brand} ` : ''}${displayName || item.name} ${item.thickness ? `${item.thickness} ` : ''}자재 상세 이미지`} 
                      fetchPriority="high"
                      loading="eager"
                      decoding="async"
                      onError={() => handleImageError(productImages[selectedImageIndex])} 
                      className="showroom-main-img"
                      style={{ objectFit: 'contain' }}
                    />
                    <div 
                      className="showroom-zoom-hint"
                      style={{
                        position: 'absolute',
                        bottom: '12px',
                        right: '12px',
                        background: 'rgba(15, 23, 42, 0.75)',
                        color: '#ffffff',
                        fontSize: '11.5px',
                        fontWeight: '600',
                        padding: '4px 10px',
                        borderRadius: '20px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        pointerEvents: 'none',
                        backdropFilter: 'blur(4px)',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
                      }}
                    >
                      <Maximize2 size={13} /> 클릭하여 확대
                    </div>
                  </>
                ) : (
                  <div className="showroom-img-placeholder" style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(0,0,0,0.03)',
                    color: 'var(--text-muted)',
                    fontSize: '15px',
                    fontWeight: '700',
                    textAlign: 'center',
                    padding: '20px'
                  }}>
                    <span>이미지 준비중</span>
                    <span style={{ fontSize: '11px', fontWeight: '500', opacity: 0.8, marginTop: '6px' }}>상품코드 기준 이미지 확인 필요</span>
                  </div>
                )}
              </div>
              <div className="showroom-img-caption" style={{ textAlign: 'center', marginTop: '10px', fontSize: '14px', color: '#475569', fontWeight: '600' }}>
                {displayName} ({item.code}){sitePhotos.has(productImages[selectedImageIndex]) ? " · 실제 시공사진" : previewLabel(productImages[selectedImageIndex])}
              </div>

              {productImages.length > 1 && (
                <div className="showroom-thumb-strip">
                  {productImages.map((src, idx) => {
                    const key = normalizeImagePath(src);
                    return (
                      <div 
                        key={key || src || idx}
                        className={`showroom-thumb-box ${selectedImageIndex === idx ? "active" : ""}`}
                        onClick={() => setSelectedImageIndex(idx)}
                      >
                        <img
                          src={src}
                          loading="lazy"
                          decoding="async"
                          onError={() => handleImageError(src)}
                          alt={`${item.brand ? `${item.brand} ` : ''}${displayName || item.name} 상세 썸네일 ${idx + 1}${previewLabel(src)}`}
                          className="showroom-thumb-img"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Info & Options */}
            <div className="showroom-meta-data">
              <div className="product-brand-badge">
                {item.brand === '동화' || item.brand === '구정' ? (
                  <>
                    <span className="category-name">{item.category}</span>
                    <span className="divider" style={{ margin: '0 6px', color: '#94a3b8' }}>&gt;</span>
                    <span className="brand-name">{getComputedBrand(item)}</span>
                    <span className="divider" style={{ margin: '0 6px', color: '#94a3b8' }}>&gt;</span>
                    <span className="sub-category">{item.subCategory || "강마루"}</span>
                    {item.series && (
                      <>
                        <span className="divider" style={{ margin: '0 6px', color: '#94a3b8' }}>&gt;</span>
                        <span className="series-name">{item.series}</span>
                      </>
                    )}
                    {item.line && (
                      <>
                        <span className="divider" style={{ margin: '0 6px', color: '#94a3b8' }}>&gt;</span>
                        <span className="line-name">{item.line}</span>
                      </>
                    )}
                  </>
                ) : isEagonProduct(item) ? (
                  <>
                    <span className="brand-name">이건마루</span>
                    <span className="divider">·</span>
                    <span className="category-name">
                      {`마루 (${getEagonMaterialType(item)})`}
                    </span>
                    <span className="divider">·</span>
                    <span className="line-name">{getEagonLineupGroup(item)}</span>
                    {getEagonSpecKey(item) && (
                      <>
                        <span className="divider">·</span>
                        <span className="spec-name">{getEagonSpecKey(item)}</span>
                      </>
                    )}
                  </>
                ) : isHansolProduct(item) ? (
                  <>
                    <span className="brand-name">한솔홈데코</span>
                    <span className="divider">·</span>
                    <span className="category-name">마루 (강마루)</span>
                    <span className="divider">·</span>
                    <span className="line-name">{getHansolGroup(item)}</span>
                    {getHansolSpec(item) && (
                      <>
                        <span className="divider">·</span>
                        <span className="spec-name">{HANSOL_SPEC_LABEL_MAP[getHansolSpec(item)] || getHansolSpec(item)}</span>
                      </>
                    )}
                  </>
                ) : isKccTrendy ? (
                  <>
                    <span className="brand-name">KCC</span>
                    <span className="divider">·</span>
                    <span className="category-name">센스타일 트랜디</span>
                    <span className="divider">·</span>
                    <span className="line-name">{kccTrendyInfo?.group || item.shape_kr || item.shape || '450각'}</span>
                  </>
                ) : isLxCatalogProduct(item) ? (
                  <>
                    <span className="brand-name">LX하우시스</span>
                    <span className="divider">·</span>
                    <span className="category-name">데코타일</span>
                    <span className="divider">·</span>
                    <span className="line-name">{getLxCatalogProduct(item)?.lineupName}</span>
                    <span className="divider">·</span>
                    <span className="spec-name">{getLxCatalogProduct(item)?.specType}</span>
                    {getLxCatalogProduct(item)?.eir && (
                      <>
                        <span className="divider">·</span>
                        <span
                          className="prestige-eir-breadcrumb-pill"
                          data-testid="detail-eir-badge"
                          style={{
                            background: '#fef3c7',
                            color: '#92400e',
                            border: '1px solid #fcd34d',
                            padding: '1px 7px',
                            borderRadius: '4px',
                            fontSize: '11.5px',
                            fontWeight: '700'
                          }}
                        >
                          동조엠보(EIR)
                        </span>
                      </>
                    )}
                  </>
                ) : isLxPrestigeProduct(item) ? (
                  <>
                    <span className="brand-name">LX하우시스</span>
                    <span className="divider">·</span>
                    <span className="category-name">데코타일</span>
                    <span className="divider">·</span>
                    <span className="line-name">프레스티지 5T (PRESTG)</span>
                    <span className="divider">·</span>
                    <span className="spec-name">{getLxPrestigeSpecType(item)}</span>
                    {hasLxPrestigeEir(item) && (
                      <>
                        <span className="divider">·</span>
                        <span
                          className="prestige-eir-breadcrumb-pill"
                          data-testid="detail-eir-badge"
                          style={{
                            background: '#fef3c7',
                            color: '#92400e',
                            border: '1px solid #fcd34d',
                            padding: '1px 7px',
                            borderRadius: '4px',
                            fontSize: '11.5px',
                            fontWeight: '700'
                          }}
                        >
                          동조엠보(EIR)
                        </span>
                      </>
                    )}
                  </>
                ) : isLxEconoPlusProduct(item) ? (
                  <>
                    <span className="brand-name">LX하우시스</span>
                    <span className="divider">·</span>
                    <span className="category-name">데코타일</span>
                    <span className="divider">·</span>
                    <span className="line-name">에코노플러스</span>
                    <span className="divider">·</span>
                    <span className="spec-name">{getLxEconoPlusSpecType(item)}</span>
                  </>
                ) : isJaeyoungDeco ? (
                  <>
                    <span className="brand-name">재영</span>
                    <span className="divider">·</span>
                    <span className="category-name">데코타일</span>
                    <span className="divider">·</span>
                    <span className="line-name">{jaeyoungInfo?.lineup}</span>
                  </>
                ) : isNox ? (
                  <>
                    <span className="brand-name">녹수</span>
                    <span className="divider">·</span>
                    <span className="category-name">데코타일</span>
                    <span className="divider">·</span>
                    <span className="line-name">{noxInfo?.lineup}</span>
                  </>
                ) : item.brand === 'KCC' ? (
                  <>
                    <span className="brand-name">KCC</span>
                    <span className="divider">·</span>
                    <span className="category-name">{item.family || item.line || item.category}</span>
                    {(item.shape_kr || item.shape) && (
                      <>
                        <span className="divider">·</span>
                        <span className="sub-category">{item.shape_kr || item.shape}</span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span className="brand-name">{getComputedBrand(item)}</span>
                    <span className="divider">·</span>
                    <span className="category-name">{item.category}</span>
                  </>
                )}
              </div>

              <h1 className="showroom-product-title">
                {isSoldOut && (
                  <span className="showroom-soldout-badge">일시 품절</span>
                )}
                {uniSeoName ? uniSeoName : isLxPrestigeProduct(item)
                  ? formatProductTitle(item)
                  : isLxEconoPlusProduct(item)
                  ? `에코노플러스 ${item.code || ''} ${item.pattern_name || item.name || ''}`.trim()
                  : isJaeyoungDeco
                  ? (jaeyoungInfo?.productName || displayName)
                  : isNox
                  ? (noxInfo?.productName || displayName)
                  : displayName}
              </h1>
              {item.code && (
                <div className="showroom-product-code">
                  <span>상품코드:</span> <strong>{item.code}</strong>
                </div>
              )}

              {/* Price display (visible to admin or shows consulting guide) */}
              <div className="showroom-price-card">
                {!showPrice ? (
                  <div className="client-consulting-box">
                    <strong className="consulting-title">가격문의</strong>
                    <p className="consulting-guide-text">제품 코드와 규격을 확인하고 견적문의를 남겨주세요. 공급가 및 시공 조건은 상담 후 안내합니다.</p>
                    {uniSpec && <p className="consulting-guide-text">이미지는 카탈로그의 부분 재단 견본입니다. 실제 색상과 전체 패턴은 실물로 확인해 주세요.</p>}
                  </div>
                ) : isDirectPricingCategory(item) ? (
                  <div className="client-consulting-box kcc-price-box">
                    <div className="showroom-detail-price" style={{ marginBottom: "12px", borderBottom: "1px solid var(--border-showroom-light)", paddingBottom: "12px" }}>
                      <span style={{ fontSize: "14px", color: "var(--text-light-gray)", marginRight: "8px" }}>가격:</span>
                      <strong style={{ fontSize: "22px", color: "var(--accent-showroom-green)" }}>
                        {item.price ? `₩${vatIncluded(item.price).toLocaleString()}원 / ${getProductUnit(item)} (부가세 포함)` : "가격문의"}
                      </strong>
                    </div>
                    <span className="price-tag-label" style={{ fontSize: '12px', color: 'var(--text-light-gray)', display: 'block', marginBottom: '4px' }}>판매 단위</span>
                    <strong className="price-num" style={{ fontSize: '18px', color: 'var(--text)', display: 'block', marginBottom: '8px' }}>1 {getProductUnit(item)}</strong>
                    <span className="price-vat" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>({getProductUnit(item)} 단위 판매 / VAT 10% 포함)</span>
                  </div>
                ) : isPrivilegedViewer ? (
                  <div className="admin-price-box">
                    <div className="showroom-detail-price" style={{ marginBottom: "16px", borderBottom: "1px solid var(--border-showroom-light)", paddingBottom: "16px" }}>
                      <span style={{ fontSize: "14px", color: "var(--text-light-gray)", marginRight: "8px" }}>가격:</span>
                      <strong style={{ fontSize: "22px", color: "var(--accent-showroom-green)" }}>
                        {displayedPrice > 0 ? `₩${displayedPrice.toLocaleString('ko-KR')}원 / ${getProductUnit(item)} (부가세 포함)` : "가격문의"}
                      </strong>
                    </div>
                    <span className="price-tag-label">등록 판매가</span>
                    <strong className="price-num">{displayedPrice > 0 ? `${displayedPrice.toLocaleString('ko-KR')}원 / ${getProductUnit(item)} (부가세 포함)` : "단가 문의"}</strong>
                    <span className="price-vat">(판매 단위: {getProductUnit(item)})</span>
                  </div>
                ) : (
                  <div className="client-consulting-box">
                    <div className="showroom-detail-price" style={{ marginBottom: "16px", borderBottom: "1px solid var(--border-showroom-light)", paddingBottom: "16px" }}>
                      <span style={{ fontSize: "14px", color: "var(--text-light-gray)", marginRight: "8px" }}>가격:</span>
                      <strong style={{ fontSize: "22px", color: "var(--accent-showroom-green)" }}>
                        {`₩${displayedPrice.toLocaleString('ko-KR')}원 / ${getProductUnit(item)} (부가세 포함)`}
                      </strong>
                    </div>
                    <span className="consulting-title">시공 견적 및 공급가 문의</span>
                    <p className="consulting-guide-text">
                      현장 조건(평수, 기존 바닥 상태, 철거 범위) 및 시공 여부에 따라 자재 공급가와 단가가 상이하게 적용됩니다. 
                      아래 견적 요청서를 작성해주시면 1:1 맞춤 견적서를 산출해 드립니다.
                    </p>
                  </div>
                )}
              </div>

              {/* Technical Specifications Highlights */}
              <div className="quick-tech-specs">
                <div className="tech-spec-item">
                  <span className="tech-label">{isKccTrendy || isLxCatalogProduct(item) ? "제품 규격" : isDongshinDeco || isJaeyoungDeco ? "공식 규격" : (item.brand === 'KCC' && item.category === '데코타일' ? "전체 규격" : "규격")}</span>
                  <span className="tech-value">
                    {isLxCatalogProduct(item)
                      ? getLxCatalogProduct(item)?.size
                      : isLxPrestigeProduct(item)
                      ? (item.specs?.size || item.size || LX_PRESTIGE_SPEC_INFO[getLxPrestigeSpecType(item)]?.size || "600×600mm")
                      : isLxEconoPlusProduct(item)
                      ? (item.specs?.size || item.size || "600×600mm")
                      : isKccTrendy
                      ? (kccTrendyInfo?.spec?.size || kccTrendyInfo?.size)
                      : isDongshinDeco
                      ? dongshinInfo?.spec?.size
                      : isJaeyoungDeco
                      ? jaeyoungInfo?.spec?.size
                      : isNox
                      ? noxInfo?.spec?.size
                      : (currentSpec || "상담 확인 필요")}
                  </span>
                </div>
                <div className="tech-spec-item">
                  <span className="tech-label">두께</span>
                  <span className="tech-value">
                    {isLxCatalogProduct(item)
                      ? getLxCatalogProduct(item)?.thickness
                      : isLxPrestigeProduct(item)
                      ? (item.thickness || item.specs?.thickness || "5.0T")
                      : isKccTrendy
                      ? (kccTrendyInfo?.spec?.thickness || kccTrendyInfo?.thickness)
                      : isDongshinDeco
                      ? dongshinInfo?.spec?.thickness
                      : isJaeyoungDeco
                      ? jaeyoungInfo?.spec?.thickness
                      : isNox
                      ? noxInfo?.spec?.thickness
                      : (item.thickness || (item.specs && item.specs.thickness) || "상담 확인 필요")}
                  </span>
                </div>
                <div className="tech-spec-item">
                  <span className="tech-label">{uniSpec || isKccTrendy || isLxCatalogProduct(item) ? "박스당 포장 수량" : isDongshinDeco || isJaeyoungDeco || isNox ? "공식 규격" : (item.brand === 'KCC' && item.category === '데코타일' ? "전체 규격" : "규격")}</span>
                  <span className="tech-value">
                    {isLxCatalogProduct(item)
                      ? `${getLxCatalogProduct(item)?.pcsPerBox}장 / BOX`
                      : isLxPrestigeProduct(item)
                      ? `${item.specs?.pcs_per_box || LX_PRESTIGE_SPEC_INFO[getLxPrestigeSpecType(item)]?.pcs} / BOX`
                      : isLxEconoPlusProduct(item)
                      ? (item.specs?.pcs_per_box ? `${item.specs.pcs_per_box} / BOX` : (item.package || 'BOX'))
                      : isKccTrendy
                      ? (kccTrendyInfo?.spec?.pcs_per_box || kccTrendyInfo?.pcsPerBox)
                      : isDongshinDeco
                      ? dongshinInfo?.spec?.pcs_per_box
                      : isJaeyoungDeco
                      ? jaeyoungInfo?.spec?.pcs_per_box
                      : isNox
                      ? noxInfo?.spec?.pcs_per_box
                      : currentPacking}
                  </span>
                </div>
                <div className="tech-spec-item">
                  <span className="tech-label">{uniSpec || isKccTrendy || isLxCatalogProduct(item) ? "박스당 시공면적" : isDongshinDeco || isJaeyoungDeco || isNox ? "박스당 시공면적" : (item.brand === 'KCC' && item.category === '데코타일' ? "BOX당 시공면적" : "시공 면적")}</span>
                  <span className="tech-value">
                    {uniSpec ? `${uniSpec.area} (${uniSpec.pyeong})` : isLxCatalogProduct(item)
                      ? `${getLxCatalogProduct(item)?.areaPerBox} (${getLxCatalogProduct(item)?.pyeongPerBox})`
                      : isLxPrestigeProduct(item)
                      ? `${item.specs?.area || LX_PRESTIGE_SPEC_INFO[getLxPrestigeSpecType(item)]?.area} (${item.specs?.box_pyeong || LX_PRESTIGE_SPEC_INFO[getLxPrestigeSpecType(item)]?.pyeong})`
                      : isLxEconoPlusProduct(item)
                      ? (item.specs?.area ? `${item.specs.area} (${item.specs?.box_pyeong || '약 0.98평'})` : "3.24㎡ (약 0.98평)")
                      : isKccTrendy ? (kccTrendyInfo?.spec?.area || kccTrendyInfo?.areaPerBox) : isDongshinDeco ? dongshinInfo?.spec?.area : isJaeyoungDeco ? jaeyoungInfo?.spec?.area : isNox ? noxInfo?.spec?.area : (
                      item.brand === 'KCC' && item.category === '데코타일' ? (
                        item.specs?.area || "3.32㎡"
                      ) : item.category === '장판' ? "M 단위 소요량 측정" : `1 ${getProductUnit(item)}당 시공 가능`
                    )}
                  </span>
                </div>
                {(item.pattern || isEagonProduct(item) || isKccTrendy || isDongshinDeco || isJaeyoungDeco || isNox) && (
                  <div className="tech-spec-item">
                    <span className="tech-label">패턴/디자인</span>
                    <span className="tech-value">
                      {item.pattern || (isKccTrendy ? (kccTrendyInfo?.group === '우드' ? '우드' : '석재 / 콘크리트') : isDongshinDeco ? dongshinInfo?.spec?.designType : isJaeyoungDeco ? jaeyoungInfo?.spec?.designType : isNox ? (noxInfo?.spec?.designType || noxInfo?.pattern) : (isEagonProduct(item) && getEagonLineupGroup(item).includes("스퀘어") ? "스톤" : "우드"))}
                    </span>
                  </div>
                )}
                <div className="tech-spec-item">
                  <span className="tech-label">배송 조건</span>
                  <span className="tech-value">
                    {isDecoTile(item) ? "동일 브랜드 데코타일 50평 이상 주문 시 무료배송" : (item.category === '장판' ? "m 단위 절단 배송" : "화물/택배 배송")}
                  </span>
                </div>
              </div>

              {/* Eagon Sibling Specs Selector ("제공되는 다른 규격") */}
              {isEagonProduct(item) && eagonSiblingSpecs.length > 0 && (
                <div className="detail-eagon-specs" style={{
                  marginBottom: '20px',
                  padding: '16px',
                  background: '#f8fafc',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>
                      제공되는 다른 규격 ({getEagonColorName(item)})
                    </span>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                      동일 색상 다른 규격 바로 이동
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {eagonSiblingSpecs.map(s => {
                      if (s.isCurrent) {
                        return (
                          <span
                            key={s.specKey}
                            style={{
                              padding: '7px 14px',
                              fontSize: '12px',
                              fontWeight: '700',
                              borderRadius: '6px',
                              background: '#2563eb',
                              color: '#ffffff',
                              border: '1px solid #2563eb',
                              boxShadow: '0 1px 2px rgba(37,99,235,0.2)'
                            }}
                          >
                            {s.label} (현재 선택됨)
                          </span>
                        );
                      }
                      if (s.isAvailable && s.product) {
                        return (
                          <button
                            key={s.specKey}
                            type="button"
                            onClick={() => navigate(`/materials/${encodeURIComponent(s.product.id || s.product.slug)}`)}
                            style={{
                              padding: '7px 14px',
                              fontSize: '12px',
                              fontWeight: '600',
                              borderRadius: '6px',
                              background: '#ffffff',
                              color: '#1e293b',
                              border: '1px solid #cbd5e1',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                            title={`${s.fullLabel} 상세페이지로 이동`}
                          >
                            {s.label}
                          </button>
                        );
                      }
                      return (
                        <span
                          key={s.specKey}
                          style={{
                            padding: '7px 14px',
                            fontSize: '12px',
                            borderRadius: '6px',
                            background: '#f1f5f9',
                            color: '#94a3b8',
                            border: '1px solid #e2e8f0',
                            cursor: 'not-allowed',
                            textDecoration: 'line-through'
                          }}
                          title="해당 색상 미제공 규격 (선택 불가)"
                        >
                          {s.label} (미제공)
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
 
              {/* Size Options Selector */}
              {item.sizeOptions && item.sizeOptions.length >= 2 && (
                <div className="detail-size-options" style={{ marginBottom: '20px' }}>
                  <span className="qty-label" style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}>규격 선택</span>
                  <div className="detail-option-chips" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {item.sizeOptions.map(opt => (
                      <button
                        key={opt.label}
                        type="button"
                        className={`detail-option-chip ${selectedOption?.label === opt.label ? 'active' : ''}`}
                        onClick={() => setSelectedOption(opt)}
                        style={{
                          padding: '8px 16px',
                          fontSize: '12px',
                          border: '1px solid #E6E2D8',
                          background: selectedOption?.label === opt.label ? 'var(--point-orange)' : '#FAF8F2',
                          color: selectedOption?.label === opt.label ? '#ffffff' : '#444',
                          cursor: 'pointer',
                          borderRadius: '4px',
                          fontWeight: '700',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
 
              {/* Quantity Counter & Action Buttons */}
              {(() => {
                const displayQtyNum = parseInt(qty, 10) || 0;
                const activeQty = Math.max(1, parseInt(qty, 10) || 1);
                return (
                  <>
                    <div className="showroom-qty-selector">
                      <span className="qty-label">
                        수량: {displayQtyNum}박스 {isDecoTile(item) && <span style={{ color: 'var(--point-gold)', fontWeight: '700', marginLeft: '6px' }}>(주문 평수: {displayQtyNum}평)</span>}
                      </span>
                      <div className="qty-counter-box">
                        <button 
                          type="button" 
                          onClick={() => setQty(Math.max(1, activeQty - 1))} 
                          className="qty-btn" 
                          aria-label="수량 감소"
                        >
                          -
                        </button>
                        <input 
                          type="number" 
                          min="1"
                          step="1"
                          value={qty} 
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === "") {
                              setQty("");
                            } else {
                              const parsed = parseInt(raw.replace(/[^0-9]/g, ""), 10);
                              setQty(isNaN(parsed) ? "" : parsed);
                            }
                          }} 
                          onBlur={() => {
                            if (qty === "" || isNaN(parseInt(qty, 10)) || parseInt(qty, 10) < 1) {
                              setQty(1);
                            }
                          }}
                          className="qty-input" 
                        />
                        <button 
                          type="button" 
                          onClick={() => setQty(activeQty + 1)} 
                          className="qty-btn" 
                          aria-label="수량 증가"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {uniSpec ? (
                      <div className="detail-decotile-shipping-notice-box" style={{padding: '12px 16px', marginBottom: '16px', fontSize: '13px'}}>
                        동일 브랜드 데코타일 50평 이상 무료배송. 제품별 박스 면적이 다르므로 실제 면적 및 운임은 견적 시 확인합니다.
                      </div>
                    ) : isDecoTile(item) && (
                      <div className="detail-decotile-shipping-notice-box" style={{
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: 'var(--radius-md)',
                        padding: '12px 16px',
                        marginBottom: '16px',
                        fontSize: '13px'
                      }}>
                        <div style={{ fontWeight: '800', color: 'var(--primary)', marginBottom: '4px' }}>🚚 데코타일 50평(50박스) 이상 무료배송</div>
                        <div style={{ fontSize: '12px', color: '#475569', marginBottom: '8px' }}>
                          * {DECOTILE_NOTICE_TEXT}
                        </div>
                        {activeQty >= 50 ? (
                          <div style={{ color: '#059669', fontWeight: '700', backgroundColor: '#ecfdf5', padding: '4px 8px', borderRadius: '4px', width: 'fit-content' }}>
                            50평(50박스) 이상 무료배송이 적용되었습니다.
                          </div>
                        ) : (
                          <div style={{ color: '#d97706', fontWeight: '700', backgroundColor: '#fff7ed', padding: '4px 8px', borderRadius: '4px', width: 'fit-content' }}>
                            무료배송까지 {50 - activeQty}박스({50 - activeQty}평) 남았습니다.
                          </div>
                        )}
                      </div>
                    )}

                    {isDirectPricingCategory(item) && (
                      <div className="kcc-calculation-summary" style={{
                        background: '#FAF8F2',
                        padding: '16px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid #E6E2D8',
                        marginBottom: '20px',
                        fontSize: '13px',
                        lineHeight: '1.6',
                        color: 'var(--text)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <span style={{ color: 'var(--text-light-gray)' }}>주문 수량:</span>
                          <strong>{displayQtyNum} {getProductUnit(item)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <span style={{ color: 'var(--text-light-gray)' }}>주문 평수:</span>
                          <strong>
                            {isDecoTile(item) ? (
                              `${displayQtyNum}평`
                            ) : item.category === '카페트타일' ? (
                              `${(displayQtyNum * 4).toFixed(2)}㎡ (약 ${(displayQtyNum * 1.21).toFixed(2)}평)`
                            ) : (
                              getProductUnit(item) === 'BOX' ? `약 ${displayQtyNum * 40}평 (20롤)` : `약 ${displayQtyNum * 5}평`
                            )}
                          </strong>
                        </div>
                        {isDecoTile(item) && (item.specs?.area || item.area_per_box) && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <span style={{ color: 'var(--text-light-gray)' }}>총 시공 가능 면적:</span>
                            <strong style={{ color: 'var(--accent-showroom-green)' }}>
                              {(displayQtyNum * parseFloat(item.specs?.area || item.area_per_box || "3.32")).toFixed(2)}㎡
                            </strong>
                          </div>
                        )}
                        {isDecoTile(item) && (
                          <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px', marginBottom: '6px' }}>
                            * {DECOTILE_NOTICE_TEXT}
                          </div>
                        )}

                        {showPrice && item.brand === '서울' && (item.line || '').includes('소폭') && (
                          <div style={{ color: 'var(--accent-showroom-green)', fontSize: '11px', margin: '4px 0', fontWeight: 'bold' }}>
                            * 10박스 이상 주문 시 80,300원/박스로 자동 적용됩니다 (현재: {activeQty >= 10 ? '할인 적용됨' : '기본가 적용'}).
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #E6E2D8', paddingTop: '8px', marginTop: '8px' }}>
                          <span style={{ fontWeight: '600' }}>총 상품금액 (부가세 포함):</span>
                          <strong style={{ color: 'var(--point-orange)', fontSize: '16px' }}>
                            {showPrice ? `${(activeQty * (
                              item.brand === '서울' && (item.line || '').includes('소폭') && activeQty >= 10 ? vatIncluded(73000) : displayedPrice
                            )).toLocaleString()}원` : '견적문의'}
                          </strong>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
 
              {/* Primary CTA Actions & Installation Consultation Block */}
              {(() => {
                const isAccessory = item.category === '부자재' || item.category === '부자재류';
                const itemUnitPrice = typeof item.price === 'number' ? item.price : (parseInt(String(item.price || 0).replace(/[^0-9]/g, ""), 10) || 0);

                return (
                  <div className="showroom-cta-block-group">
                    {/* Block A: 자재 구매 및 견적 상담 */}
                    <div className="detail-purchase-section-block">
                      {isDirectPricingCategory(item) ? (
                        <>
                          <div className="purchase-block-header">
                            <span className="purchase-badge">자재만 구매</span>
                            <span className="price-material-notice">(자재 단품 금액 / 시공비 별도)</span>
                          </div>

                          {isSoldOut ? (
                            <div className="detail-soldout-container">
                              <div className="detail-soldout-alert">
                                <AlertTriangle size={18} className="soldout-alert-icon" />
                                <div>
                                  <strong>일시 품절 안내</strong>
                                  <p>현재 본 제품은 제조사/공급사 사정으로 일시 품절되어 바로구매 및 장바구니 담기가 불가능합니다.</p>
                                </div>
                              </div>
                              <div className="showroom-main-actions">
                                <button 
                                  type="button" 
                                  className="btn-main-cart btn-disabled-soldout" 
                                  disabled
                                  title="현재 일시 품절 상태입니다."
                                >
                                  일시 품절 (구매 불가)
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="showroom-main-actions">
                              <button 
                                type="button" 
                                className="btn-main-cart" 
                                onClick={handleAddToCart}
                                disabled={isSubmitting}
                              >
                                <ShoppingCart size={18} style={{ marginRight: '6px' }} /> 장바구니 담기
                              </button>
                              <button 
                                type="button" 
                                className="btn-main-buy" 
                                onClick={handleDirectBuy} 
                                disabled={isSubmitting}
                                style={{ backgroundColor: 'var(--point-orange)', borderColor: 'var(--point-orange)' }}
                              >
                                <CheckCircle size={18} style={{ marginRight: '6px' }} /> 바로구매
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="showroom-main-actions">
                          <button 
                            type="button" 
                            className="btn-main-buy" 
                            onClick={handleInstallationConsult} 
                            disabled={isSubmitting}
                            style={{ width: '100%', fontSize: '16px', padding: '14px', backgroundColor: 'var(--point-gold)', borderColor: 'var(--point-gold)' }}
                          >
                            <FileText size={18} style={{ marginRight: '6px' }} /> 맞춤 견적 및 단가 문의하기
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Block B: 시공도 필요하세요? (Non-accessory only) */}
                    {!isAccessory && (
                      <div className="detail-installation-consult-card">
                        <div className="consult-card-header">
                          <span className="consult-badge">자재 + 시공 상담</span>
                          <h4>시공도 필요하세요?</h4>
                          <p>선택한 자재로 시공까지 함께 상담받으세요.</p>
                        </div>
                        <button 
                          type="button" 
                          className="btn-installation-consult"
                          onClick={handleInstallationConsult}
                          disabled={isSubmitting}
                        >
                          <Calculator size={18} style={{ marginRight: '6px' }} /> 이 자재로 시공 견적 상담
                        </button>
                        <p className="consult-notice-text">
                          ※ 시공비는 면적과 현장 조건을 확인한 뒤 안내합니다.
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Secondary Actions: Kakao, Phone */}
              <div className="showroom-action-buttons" style={{ marginTop: '16px' }}>
                <a href={KAKAO_CHAT_URL} target="_blank" rel="noopener noreferrer" className="btn-showroom-quote text-center btn-kakao-action" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEE500', color: '#191919', border: 'none', fontWeight: '700', textDecoration: 'none' }}>
                  💬 카카오톡 1:1 상담
                </a>
                <a href="tel:02-487-9775" className="btn-showroom-phone">
                  <Phone size={16} /> 전화 상담문의
                </a>
              </div>

              {/* 3줄 보조 버튼/링크: 자재 샘플북 요청 */}
              <div className="showroom-sub-actions-single" style={{ marginTop: '16px', textAlign: 'center' }}>
                <button className="btn-sub-utility-link" onClick={() => navigate(uniSpec ? "/samplebooks?bookId=kdf-unideco-2023" : "/samplebooks")}>
                  <BookOpen size={14} style={{ marginRight: '4px', verticalAlign: 'middle' }} /> 
                  <span style={{ verticalAlign: 'middle' }}>자재 샘플북 요청</span>
                </button>
              </div>

            </div>
          </div>

          {/* ==========================================
             2. Split Columns: Left Content / Right Sticky Widget
             ========================================== */}
          <div className="showroom-body-split">
            
            {/* Left Content Area (Features, Guidelines, Space examples) */}
            <div className="showroom-detailed-content">
              <section className="detail-doc-section detail-shipping-notice" aria-labelledby="detail-shipping-heading">
                <h2 id="detail-shipping-heading" className="detail-shipping-notice-title">배송비는 기본 착불입니다</h2>
                <p className="detail-shipping-notice-methods">대신화물 · 경동화물 · 택배 · 퀵 서비스</p>
                {isDecoTile(item) && <p className="detail-shipping-notice-free">{uniSpec ? "동일 브랜드 데코타일 50평 이상 무료배송. 제품별 박스 면적이 다르므로 실제 면적 및 운임은 견적 시 확인합니다." : DECOTILE_NOTICE_TEXT}</p>}
              </section>

              {isKccTrendy ? (
                <>
                  {/* B. 제품 상세 규격 */}
                  <section className="detail-doc-section">
                    <div className="section-title-with-badge">
                      <h2 className="doc-section-title">제품 상세 규격</h2>
                      <span className="section-badge-kcc">KCC 공식 규격</span>
                    </div>
                    <div className="doc-accent-bar"></div>
                    
                    {/* 현재 선택 제품 규격표 */}
                    <div className="spec-table-frame" style={{ marginBottom: '24px' }}>
                      <table className="tech-spec-table">
                        <tbody>
                          <tr>
                            <th>제조 브랜드</th>
                            <td>KCC글라스 (KCC Glass)</td>
                            <th>제품 라인업</th>
                            <td>센스타일 트랜디 ({kccTrendyInfo?.group})</td>
                          </tr>
                          <tr>
                            <th>제품 식별 코드</th>
                            <td>{item.code || "코드 정보 없음"}</td>
                            <th>패턴 / 디자인</th>
                            <td>{item.pattern || (kccTrendyInfo?.group === '우드' ? '우드 (Wood)' : '석재 / 콘크리트')}</td>
                          </tr>
                          <tr>
                            <th>제품 두께</th>
                            <td><strong>{kccTrendyInfo?.spec?.thickness || kccTrendyInfo?.thickness}</strong></td>
                            <th>제품 가로세로 규격</th>
                            <td><strong>{kccTrendyInfo?.spec?.size || kccTrendyInfo?.size}</strong></td>
                          </tr>
                          <tr>
                            <th>박스당 포장 수량</th>
                            <td><strong>{kccTrendyInfo?.spec?.pcs_per_box || kccTrendyInfo?.pcsPerBox}</strong> ({kccTrendyInfo?.spec?.packing || kccTrendyInfo?.packing})</td>
                            <th>박스당 시공 면적</th>
                            <td><strong>{kccTrendyInfo?.spec?.area || kccTrendyInfo?.areaPerBox}</strong> (약 1평)</td>
                          </tr>
                          <tr>
                            <th>재질 분류</th>
                            <td>LVT (Luxury Vinyl Tile) 고급 데코타일</td>
                            <th>권장 접착제</th>
                            <td>KCC 권장 친환경 데코타일 전용 접착제</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* 센스타일 트랜디 라인업별 규격 비교표 (450각 / 600각 / 우드) */}
                    <div className="kcc-trendy-lineup-comparison-wrap">
                      <h3 className="kcc-comparison-title">센스타일 트랜디 전 제품군 규격 안내</h3>
                      <div className="kcc-table-scroll-wrapper">
                        <table className="kcc-comparison-table">
                          <thead>
                            <tr>
                              <th>제품군</th>
                              <th>두께</th>
                              <th>규격</th>
                              <th>박스 수량</th>
                              <th>박스 시공면적</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className={kccTrendyInfo?.group === '450각' ? 'row-current-product' : ''}>
                              <td>
                                트랜디 450각
                                {kccTrendyInfo?.group === '450각' && <span className="current-product-pill">현재 제품</span>}
                              </td>
                              <td>3.0T</td>
                              <td>457.2 × 457.2mm</td>
                              <td>16매</td>
                              <td>3.31㎡</td>
                            </tr>
                            <tr className={kccTrendyInfo?.group === '600각' ? 'row-current-product' : ''}>
                              <td>
                                트랜디 600각
                                {kccTrendyInfo?.group === '600각' && <span className="current-product-pill">현재 제품</span>}
                              </td>
                              <td>3.0T</td>
                              <td>600 × 600mm</td>
                              <td>9매</td>
                              <td>3.24㎡</td>
                            </tr>
                            <tr className={kccTrendyInfo?.group === '우드' ? 'row-current-product' : ''}>
                              <td>
                                트랜디 우드
                                {kccTrendyInfo?.group === '우드' && <span className="current-product-pill">현재 제품</span>}
                              </td>
                              <td>3.0T</td>
                              <td>184 × 950mm</td>
                              <td>19매</td>
                              <td>3.32㎡</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                      <p className="kcc-table-note">
                        * 센스타일 트랜디 450각의 실제 정밀 규격은 457.2 × 457.2mm(16매/3.31㎡)입니다. 제품군별 규격과 입수량이 상이하므로 실측 평수에 맞추어 수량을 선택해 주시기 바랍니다.
                      </p>
                    </div>
                  </section>

                  {/* C. 쇼핑몰형 순차 상세 이미지 영역 (갤러리에 없는 추가 상세 설명 이미지만 표시) */}
                  <ProductDetailImages 
                    images={supplementaryDetailImages} 
                    productName={displayName || item.name} 
                    sectionTitle="제품 상세 이미지"
                  />

                  {/* D. 제품 특장점 */}
                  <section className="detail-doc-section">
                    <h2 className="doc-section-title">제품 특장점</h2>
                    <div className="doc-accent-bar"></div>
                    <div className="kcc-features-grid">
                      <div className="kcc-feature-card">
                        <div className="feature-icon-badge">✨</div>
                        <div className="feature-card-content">
                          <h4>부담없는 가격 및 만족스러운 품질</h4>
                          <p>다양한 공간에 실용적이고 능동적으로 적용할 수 있는 고품질 LVT 바닥재</p>
                        </div>
                      </div>
                      <div className="kcc-feature-card">
                        <div className="feature-icon-badge">🏛️</div>
                        <div className="feature-card-content">
                          <h4>천연 질감의 다채로운 디자인</h4>
                          <p>콘크리트, 석재 등 다양한 디자인 패턴으로 고객이 원하는 실내 공간을 취향에 맞게 구현</p>
                        </div>
                      </div>
                      <div className="kcc-feature-card">
                        <div className="feature-icon-badge">🏢</div>
                        <div className="feature-card-content">
                          <h4>상업공간 및 실내 인테리어 최적화</h4>
                          <p>소규모 사무실, 상업시설 등 실내 디자인과 모던한 감각이 요구되는 공간에 이상적</p>
                        </div>
                      </div>
                      <div className="kcc-feature-card">
                        <div className="feature-icon-badge">📐</div>
                        <div className="feature-card-content">
                          <h4>최신 트렌드 반영 및 정밀 가공</h4>
                          <p>최신 설비 및 정밀한 가공으로 시공 시 다양한 형태의 디자인을 정교하고 매끄럽게 연출</p>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* E. 제품 구조 및 용도 */}
                  <section className="detail-doc-section">
                    <h2 className="doc-section-title">제품 구조</h2>
                    <div className="doc-accent-bar"></div>
                    <p className="doc-section-helper">
                      KCC 센스타일 트랜디는 4단계 고내구성 다층 구조로 설계되어 일상 스크래치 방지와 탁월한 보행감을 제공합니다.
                    </p>
                    <div className="kcc-structure-layer-stack">
                      <div className="structure-layer-card">
                        <span className="layer-step-num">Layer 1</span>
                        <div className="layer-details">
                          <h4>Skin층 (Wear Layer)</h4>
                          <p>표면 내마모성을 극대화하여 스크래치 및 일상 오염으로부터 자재를 보호하는 특수 표면층</p>
                        </div>
                      </div>
                      <div className="structure-layer-card">
                        <span className="layer-step-num">Layer 2</span>
                        <div className="layer-details">
                          <h4>인쇄층 (Printed Layer)</h4>
                          <p>천연 콘크리트, 석재, 우드의 고유한 결을 사실감 있게 표현한 고해상도 디자인 인쇄층</p>
                        </div>
                      </div>
                      <div className="structure-layer-card">
                        <span className="layer-step-num">Layer 3</span>
                        <div className="layer-details">
                          <h4>중재층 (Middle Layer)</h4>
                          <p>온도 및 습도 변화에 따른 수축·팽창을 억제하고 치수 안정성을 보장하는 중간 코어층</p>
                        </div>
                      </div>
                      <div className="structure-layer-card">
                        <span className="layer-step-num">Layer 4</span>
                        <div className="layer-details">
                          <h4>하재층 (Bottom Layer)</h4>
                          <p>바닥 접착제와의 결합력을 향상시키고 충격을 흡수하여 견고한 보행감을 형성하는 하부층</p>
                        </div>
                      </div>
                    </div>

                    <div className="kcc-application-guideline-box">
                      <span className="guideline-badge">제품 용도 및 유지관리</span>
                      <p className="guideline-main-desc">
                        • <strong>권장 적용처:</strong> 소규모 사무실, 상업시설 등 실내 디자인이 요구되는 장소
                      </p>
                      <p className="guideline-sub-notice">
                        * 단, 중량물의 이동이 잦고 보행이 빈번한 장소에 적용 시에는 내구성 증진을 위하여 필수적으로 주기적인 왁스코팅이 필요합니다.
                      </p>
                    </div>
                  </section>
                </>
              ) : isDongshinDeco ? (
                <DongshinDetailSection item={item} info={dongshinInfo} />
              ) : isJaeyoungDeco ? (
                <JaeyoungDetailSection item={item} info={jaeyoungInfo} />
              ) : isNox ? (
                <NoxDetailSection item={item} info={noxInfo} />
              ) : isLxCatalogProduct(item) ? (
                <LxCatalogDetailSection item={item} spaceExamples={spaceExamples} />
              ) : isLxPrestigeProduct(item) ? (
                <LxPrestigeDetailSection item={item} />
              ) : isLxEconoPlusProduct(item) ? (
                <LxEconoPlusDetailSection item={item} />
              ) : (
                <>
                  {/* Features List Section */}
                  <section className="detail-doc-section">
                    <h2 className="doc-section-title">제품 정보 및 특장점</h2>
                    <div className="doc-accent-bar"></div>
                    <ul className="doc-features-list">
                      {displayFeatures.map((feat, index) => (
                        <li key={index} className="feature-list-item">
                          <div className="check-bullet">✔</div>
                          <p>{feat}</p>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* Recommended Spaces Tags */}
                  <section className="detail-doc-section">
                    <h2 className="doc-section-title">주요 권장 공간</h2>
                    <div className="doc-accent-bar"></div>
                    <div className="space-tags-strip">
                      {displaySpaces.map((space, index) => (
                        <span key={index} className="space-tag">{space}</span>
                      ))}
                    </div>
                  </section>

                  {/* KCC Product Intro Section */}
                  {item.brand === 'KCC' && (item.common_intro || item.shape_intro) && (
                    <section className="detail-doc-section">
                      <h2 className="doc-section-title">제품 소개</h2>
                      <div className="doc-accent-bar"></div>
                      <div className="kcc-product-intro-box" style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', lineHeight: '1.7', color: '#334155' }}>
                        {item.common_intro && (
                          <p style={{ fontWeight: '600', marginBottom: '10px', color: '#0f172a', fontSize: '15px' }}>{item.common_intro}</p>
                        )}
                        {item.shape_intro && (
                          <p style={{ color: '#475569', fontSize: '14px' }}>[{item.shape_kr || item.shape}] {item.shape_intro}</p>
                        )}
                      </div>
                    </section>
                  )}

                  {/* Technical Specifications Table */}
                  <section className="detail-doc-section">
                    <h2 className="doc-section-title">자재 규격 상세표</h2>
                    <div className="doc-accent-bar"></div>
                    <div className="spec-table-frame">
                      <table className="tech-spec-table">
                        <tbody>
                          {(item.brand === '동신' && item.category === '데코타일' && ['아트타일', '아트하우스', '아트에코차음'].includes(item.line)) || (item.brand === 'LX' && item.category === '데코타일') ? (
                            <>
                              <tr>
                                <th>제조 브랜드</th>
                                <td>{getComputedBrand(item)}</td>
                                <th>카테고리</th>
                                <td>{item.category || "자재"}</td>
                              </tr>
                              <tr>
                                <th>라인업</th>
                                <td>{item.line}</td>
                                <th>컬렉션</th>
                                <td>{item.collection || "Art Tile"}</td>
                              </tr>
                              <tr>
                                <th>시리즈</th>
                                <td>{item.series}</td>
                                <th>자재 식별 코드</th>
                                <td>{item.code || "코드 정보 없음"}</td>
                              </tr>
                              <tr>
                                <th>제품 가로세로 규격</th>
                                <td>{item.specs?.size || "규격 확인 필요"}</td>
                                <th>포장 패킹 단위</th>
                                <td>{item.specs?.packing || "상담 확인 필요"}</td>
                              </tr>
                              <tr>
                                <th>카탈로그</th>
                                <td>{item.catalog || "동신포리마 2026 E-Catalog"}</td>
                                <th>권장 접착 자재</th>
                                <td>데코타일 본드</td>
                              </tr>
                            </>
                          ) : item.brand === '이건' ? (
                            <>
                              <tr>
                                <th>제조 브랜드</th>
                                <td>이건마루</td>
                                <th>카테고리</th>
                                <td>{item.category || "마루"} ({eagonInfo?.classification || "마루"})</td>
                              </tr>
                              <tr>
                                <th>제품군</th>
                                <td>{item.line || "이건마루 라인"}</td>
                                <th>자재 식별 코드</th>
                                <td>{item.code || "코드 정보 없음"}</td>
                              </tr>
                              <tr>
                                <th>두께 규격</th>
                                <td>{eagonInfo?.thickness || "상담 확인 필요"}</td>
                                <th>제품 기본 규격</th>
                                <td>{eagonInfo?.size || "상담 확인 필요"}</td>
                              </tr>
                              <tr>
                                <th>포장 패킹 단위</th>
                                <td>{eagonInfo?.packing || "상담 확인 필요"}</td>
                                <th>판매 단위</th>
                                <td>평 (현장 실측 기준 소요량 산정)</td>
                              </tr>
                              <tr>
                                <th>권장 접착 자재</th>
                                <td>이건마루 친환경 황토풀 / 전용 마루 본드</td>
                                <th>포장/입수</th>
                                <td>상담 확인 필요</td>
                              </tr>
                            </>
                          ) : isHansolProduct(item) ? (
                            <>
                              <tr>
                                <th>제조 브랜드</th>
                                <td>한솔홈데코</td>
                                <th>카테고리</th>
                                <td>마루 (강마루)</td>
                              </tr>
                              <tr>
                                <th>제품군</th>
                                <td>{getHansolGroup(item)}</td>
                                <th>규격 라인업</th>
                                <td>{HANSOL_SPEC_LABEL_MAP[getHansolSpec(item)] || item.subLine || item.line || "규격 확인"}</td>
                              </tr>
                              <tr>
                                <th>두께 규격</th>
                                <td>{item.thickness || "7.5T"}</td>
                                <th>제품 기본 규격</th>
                                <td>{item.specs?.size || item.size_text || item.spec || "규격 확인 필요"}</td>
                              </tr>
                              <tr>
                                <th>포장 패킹 단위</th>
                                <td>{item.specs?.packing || item.unit || item.package || "상담 확인 필요"}</td>
                                <th>자재 식별 코드</th>
                                <td>{item.code || item.product_code || item.name}</td>
                              </tr>
                              <tr>
                                <th>권장 접착 자재</th>
                                <td>접착식 시공 (SB마루 전용 친환경 접착제)</td>
                                <th>패턴 분류</th>
                                <td>{getHansolGroup(item) === "SB스톤 컬렉션" ? "스톤 (대리석 질감)" : "우드 (원목 질감)"}</td>
                              </tr>
                            </>
                          ) : item.category === '장판' ? (
                            <>
                              <tr>
                                <th>브랜드</th>
                                <td>{(() => {
                                    const b = (item.brand || "").trim();
                                    return (b.includes("현대") || b.includes("Hyundai")) ? "현대" 
                                         : (b.includes("KCC")) ? "KCC" 
                                         : (b.includes("LX") || b.includes("LG") || b.includes("하우시스")) ? "LX" 
                                         : b;
                                })()}</td>
                                <th>라인업</th>
                                <td>{item.line || item.description || "정보 없음"}</td>
                              </tr>
                              <tr>
                                <th>두께 규격</th>
                                <td>{item.thickness || "두께 정보 없음"}</td>
                                <th>제품 가로세로 규격</th>
                                <td>{item.specs?.size || item.spec || "제품별 규격 문의"}</td>
                              </tr>
                              <tr>
                                <th>포장 패킹 단위</th>
                                <td>{item.specs?.packing || item.packing || "Roll 단위"}</td>
                                <th>판매 단위</th>
                                <td>M (1M 단위 절단 판매 가능)</td>
                              </tr>
                              <tr>
                                <th>자재 식별 코드</th>
                                <td>{item.code || "코드 정보 없음"}</td>
                                <th>권장 접착 자재</th>
                                <td>장판 전용 웰딩 시공 / 본드</td>
                              </tr>
                            </>
                          ) : (item.brand === 'KCC' || item.brand === 'KCC글라스' || (item.brand && item.brand.includes('KCC'))) && item.category === '데코타일' ? (
                            <>
                              <tr>
                                <th>제조 브랜드</th>
                                <td>KCC글라스</td>
                                <th>제품군</th>
                                <td>{item.line || item.family || (item.code?.startsWith('B') ? "센스레이" : "센스타일 프로")}</td>
                              </tr>
                              <tr>
                                <th>제품코드</th>
                                <td>{item.code}</td>
                                <th>패턴명</th>
                                <td>{item.pattern || "기본 패턴"}</td>
                              </tr>
                              <tr>
                                <th>형태</th>
                                <td>{item.shape || item.specs?.shape || "일반 우드"}</td>
                                <th>두께</th>
                                <td>{item.thickness || item.specs?.thickness || (item.code?.startsWith('B') ? "5.0T" : "3.0T")}</td>
                              </tr>
                              <tr>
                                <th>규격 (폭 × 길이)</th>
                                <td>{item.specs?.size || item.size_text || item.spec || "규격 확인 필요"}</td>
                                <th>판매단위</th>
                                <td>BOX</td>
                              </tr>
                              <tr>
                                <th>박스당 수량</th>
                                <td>{item.specs?.pcs_per_box || (item.unit?.includes('매') ? item.unit.split('/')[0] : "상담 확인 필요")}</td>
                                <th>박스당 시공면적</th>
                                <td>{item.specs?.area || item.area_per_box || (item.unit?.includes('㎡') ? item.unit.split('/')[1] : "상담 확인 필요")}</td>
                              </tr>
                              <tr>
                                <th>권장 접착제</th>
                                <td colSpan="3">{item.code?.startsWith('B') ? "센스풀 (2K-5000) 아크릴계 접착제 (표준도포량 0.3~0.4kg/㎡, 바닥 습도 4.5% 이하 현장)" : "제조사 권장 데코타일 전용 접착제 (현장 조건에 맞는 접착제 선택 필요)"}</td>
                              </tr>
                            </>
                          ) : (
                            <>
                              <tr>
                                <th>제조 브랜드</th>
                                <td>{getComputedBrand(item)}</td>
                                <th>카테고리</th>
                                <td>{item.category || "자재"}</td>
                              </tr>
                              <tr>
                                <th>자재 식별 코드</th>
                                <td>{item.code || "코드 정보 없음"}</td>
                                <th>패턴명</th>
                                <td>{item.pattern || (item.code === 'TW 5120G' ? '오크' : (formatShapeOrPattern(item.line) || "기본 패턴"))}</td>
                              </tr>
                              <tr>
                                <th>두께 규격</th>
                                <td>{item.specs?.thickness || item.thickness || (isDecoTile(item) ? "3.0mm(T)" : "상담 문의")}</td>
                                <th>제품 가로세로 규격</th>
                                <td>{item.specs?.size || "규격 확인 필요"}</td>
                              </tr>
                              <tr>
                                <th>포장 패킹 단위</th>
                                <td>{item.specs?.packing || "상담 확인 필요"}</td>
                                <th>판매 단위</th>
                                <td>{uniSpec ? `BOX (1박스 ${uniSpec.area}, ${uniSpec.pyeong})` : isDecoTile(item) ? "박스 또는 평 (1박스는 3.32㎡, 약 1평 마감)" : "평 (자재 1박스는 약 1평 면적을 마감합니다)"}</td>
                              </tr>
                              <tr>
                                <th>권장 접착 자재</th>
                                <td colSpan="3">{uniSpec ? "제품별 시공 방식 및 권장 접착제 상담 확인" : isDecoTile(item) ? "데코타일 본드" : (item.adhesive || "상담 문의")}</td>
                              </tr>
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}

              {/* 전체 자재 카테고리 공통 쇼핑몰형 상세 이미지 (갤러리에 없는 추가 상세 설명 이미지만 표시) */}
              {!isKccTrendy && !isDongshinDeco && !isJaeyoungDeco && !isNox && !isLxCatalogProduct(item) && (
                <>
                  <ProductDetailImages 
                    images={supplementaryDetailImages.length > 0 ? supplementaryDetailImages : (item.detailImages || [])} 
                    productName={displayName || item.name} 
                    sectionTitle="제품 상세 이미지"
                  />
                  {Array.isArray(item.descriptionImages) && item.descriptionImages.length > 0 && (
                    <ProductDetailImages
                      images={item.descriptionImages}
                      productName={displayName || item.name}
                      sectionTitle="제품 상세 설명 및 규격"
                    />
                  )}
                  {Array.isArray(item.cautionImages) && item.cautionImages.length > 0 && (
                    <ProductDetailImages
                      images={item.cautionImages}
                      productName={displayName || item.name}
                      sectionTitle="시공 및 취급 주의사항"
                    />
                  )}
                </>
              )}

              {/* Show actual published installations for this exact material first. */}
              <ConstructionCaseExamples onCasesLoaded={setGalleryCases} material={item} fallback={
                <>
                  {!isDongshinDeco && !isLxPrestigeProduct(item) && !isJaeyoungDeco && !isNox && !isLxCatalogProduct(item) && (
                                  <section className="detail-doc-section">
                                    <h2 className="doc-section-title">이 자재가 적용된 공간 예시</h2>
                                    <div className="doc-accent-bar"></div>
                                    <p className="doc-section-helper">현재 선택한 자재 패턴과 이미지를 기반으로 한 가상 공간 적용 시뮬레이션입니다.</p>
                                    <div className="virtual-space-grid">
                                      {spaceExamples.map((ex, idx) => (
                                        <div key={idx} className={`virtual-space-card ${item.category === '벽지' ? 'category-wall' : 'category-floor'}`}>
                                          <div className="space-card-img-wrapper">
                                            <img 
                                              src={ex.image} 
                                              alt={ex.title} 
                                              className="space-card-img"
                                              onError={(e) => { 
                                                e.target.onerror = null; 
                                                e.target.src = item.thumbnail || "/images/no-image.svg"; 
                                              }}
                                            />
                                            <div className="space-card-overlay"></div>
                                            <div className="space-card-info">
                                              <h3 className="space-card-title">{ex.title}</h3>
                                              <p className="space-card-desc">{ex.subtitle}</p>
                                              <span className="space-card-badge">{item.brand} {item.code}</span>
                                            </div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </section>
                                )}
                </>
              } />

              {/* Guidelines Section */}
              {!isDongshinDeco && !isLxPrestigeProduct(item) && !isJaeyoungDeco && !isNox && !isLxCatalogProduct(item) && (
                <section className="detail-doc-section">
                  <h2 className="doc-section-title">시공 전 유의 사항 안내</h2>
                  <div className="doc-accent-bar"></div>
                  <div className="guidelines-card-list">
                    {item.brand === '이건' ? (
                      <>
                        <div className="guide-card-item">
                          <AlertTriangle className="guide-card-icon text-warn" />
                          <div className="guide-card-text">
                            <h5>현장 실측 및 추가 비용 변동성</h5>
                            <p>기존 바닥 수평, 걸레받이, 문턱, 철거 상태, 양중 조건에 따라 추가 공사 비용이 발생할 수 있습니다.</p>
                          </div>
                        </div>
                        
                        <div className="guide-card-item">
                          <HelpCircle className="guide-card-icon text-info" />
                          <div className="guide-card-text">
                            <h5>기존 바닥 철거 여부 체크</h5>
                            <p>마루 시공 전 기존 바닥 위에 덧방 시공이 가능한지, 철거가 필요한지 현장 확인이 필요합니다.</p>
                          </div>
                        </div>

                        <div className="guide-card-item">
                          <ShieldCheck className="guide-card-icon text-success" />
                          <div className="guide-card-text">
                            <h5>양중 및 엘리베이터 환경</h5>
                            <p>고층 빌딩, 아파트 시공 시 엘리베이터 미확보 또는 사다리차 접근 불가 시 별도 운반비가 발생할 수 있습니다.</p>
                          </div>
                        </div>

                        {(String(item.line).includes("라르고") || String(item.line).includes("포레스타")) && (
                          <div className="guide-card-item">
                            <AlertTriangle className="guide-card-icon text-warn" style={{ color: '#d97706' }} />
                            <div className="guide-card-text">
                              <h5>천연 원목 제품 색상 차이</h5>
                              <p>라르고/포레스타 같은 천연 원목 제품은 심재와 변재 차이로 밝은색, 중간색, 어두운색이 자연스럽게 혼합될 수 있습니다.</p>
                            </div>
                          </div>
                        )}

                        <div className="guide-card-item">
                          <HelpCircle className="guide-card-icon text-info" />
                          <div className="guide-card-text">
                            <h5>실물 샘플 확인 권장</h5>
                            <p>모니터와 조명 환경에 따라 색상이 다르게 보일 수 있으므로 최종 선택 전 샘플 확인을 권장합니다.</p>
                          </div>
                        </div>
                      </>
                    ) : (item.brand === 'KCC' || item.brand === 'KCC글라스' || (item.brand && item.brand.includes('KCC'))) && item.category === '데코타일' ? (
                      <>
                        <div className="guide-card-item">
                          <ShieldCheck className="guide-card-icon text-success" />
                          <div className="guide-card-text">
                            <h5>1. LOT 번호 확인 및 동일 LOT 사용</h5>
                            <p>시공 전 제품 박스의 LOT 번호를 반드시 확인하고, 동일 공간에는 동일한 LOT 번호의 제품만 사용해 이색 방지 조치를 취합니다.</p>
                          </div>
                        </div>
                        <div className="guide-card-item">
                          <AlertTriangle className="guide-card-icon text-warn" />
                          <div className="guide-card-text">
                            <h5>2. 시공면 상태 및 바닥 수분 함수율 확인</h5>
                            <p>시공 바닥면의 수분(수분 함수율 5% 이하 기준), 평활도, 균열 및 바탕 강도를 사전 점검하고 신축 및 수분 과다 현장은 충분한 건조 후 시공합니다.</p>
                          </div>
                        </div>
                        <div className="guide-card-item">
                          <HelpCircle className="guide-card-icon text-info" />
                          <div className="guide-card-text">
                            <h5>3. 시공면 오염물 및 이물질 완전 제거</h5>
                            <p>바탕면의 먼지, 유분, 접착제 잔여물, 레이턴스 등 접착 저해 요소를 청소 및 샌딩 조치하여 청결한 상태를 유지합니다.</p>
                          </div>
                        </div>
                        <div className="guide-card-item">
                          <ShieldCheck className="guide-card-icon text-success" />
                          <div className="guide-card-text">
                            <h5>4. 제조사 권장 전용 접착제 선택 및 사용</h5>
                            <p>제품 및 현장 상황(난방 여부, 습기 상태, 상업 현장 조건)에 맞는 제조사 권장 전용 데코타일 접착제를 선택하여 적정 도포량을 준수합니다.</p>
                          </div>
                        </div>
                        <div className="guide-card-item">
                          <AlertTriangle className="guide-card-icon text-warn" />
                          <div className="guide-card-text">
                            <h5>5. 타일 뒷면 방향 표시 확인 및 순방향 시공</h5>
                            <p>제품 뒷면에 인쇄된 화살표 등 방향 표시를 확인하여 동일한 방향으로 순차 시공하여 이색 및 질감 차이를 예방합니다.</p>
                          </div>
                        </div>
                        <div className="guide-card-item">
                          <ShieldCheck className="guide-card-icon text-success" />
                          <div className="guide-card-text">
                            <h5>6. 접착 후 롤러를 이용한 충분한 압착</h5>
                            <p>접착제 도포 후 오픈 타임을 준수하여 시공하고, 부착 후 50kg 핸들 롤러 등으로 바닥 전면을 충분히 압착하여 기포를 제거합니다.</p>
                          </div>
                        </div>
                        <div className="guide-card-item">
                          <HelpCircle className="guide-card-icon text-info" />
                          <div className="guide-card-text">
                            <h5>7. 동절기 실온 유지 및 양생 후 관리</h5>
                            <p>동절기 시공 시 실온 15℃ 이상을 유지하고, 시공 후 24시간 이상 양생 기간 동안 보행을 제한하며 제조사 지침에 따라 유지관리합니다.</p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="guide-card-item">
                          <AlertTriangle className="guide-card-icon text-warn" />
                          <div className="guide-card-text">
                            <h5>현장 실측 및 추가 비용 변동성</h5>
                            <p>기존 바닥 수평 불균형이 극심한 경우, 평탄화 작업(보수 및 샌딩)으로 인한 부가 공사비용이 별도 청구될 수 있습니다.</p>
                          </div>
                        </div>
                        
                        <div className="guide-card-item">
                          <HelpCircle className="guide-card-icon text-info" />
                          <div className="guide-card-text">
                            <h5>기존 바닥 철거 여부 체크</h5>
                            <p>마루나 장판 등 기존 바닥 위에 덧방 시공이 불가한 심한 오염/습기 상태일 경우, 기존 바닥의 선철거 공정이 반드시 필요합니다.</p>
                          </div>
                        </div>

                        <div className="guide-card-item">
                          <ShieldCheck className="guide-card-icon text-success" />
                          <div className="guide-card-text">
                            <h5>양중 및 엘리베이터 환경</h5>
                            <p>고층 빌딩/아파트 시공 시 화물 엘리베이터 미확보 또는 사다리차 접근 불가 시 계단 운반(양중비)이 발생하게 됩니다.</p>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </section>
              )}

            </div>

            {/* Right Column: Sticky Quote card */}
            <aside className="showroom-sticky-widget">
              <div className="sticky-consulting-card">
                <span className="sticky-badge">DK FLOOR SHOWROOM</span>
                <h4 className="sticky-product-name">{displayName}</h4>
                <div className="sticky-product-code">자재코드: {item.code}</div>
                
                <div className="sticky-contact-number">
                  <span className="contact-label-txt">실시간 직통 견적 전화</span>
                  <a href="tel:02-487-9775" className="contact-phone-link">
                    <Phone size={14} /> 02-487-9775
                  </a>
                </div>

                <div className="sticky-button-stack">
                  <button className="btn-sticky-quote" onClick={handleEstimate}>
                    견적문의 접수하기
                  </button>
                  <button className="btn-sticky-sample" onClick={() => navigate(uniSpec ? "/samplebooks?bookId=kdf-unideco-2023" : "/samplebooks")}>
                    자재 샘플북 신청
                  </button>
                </div>

                <div className="sticky-operations-info">
                  <div className="op-row">
                    <Clock size={12} />
                    <span>평일 07:00 ~ 18:00</span>
                  </div>
                  <div className="op-row">
                    <Clock size={12} />
                    <span>주말 07:00 ~ 12:00</span>
                  </div>
                  <div className="op-row">
                    <MapPin size={12} />
                    <span>경기 하남시 서하남로 37</span>
                  </div>
                </div>
              </div>
            </aside>

          </div>

          {/* ==========================================
             3. Related Products Section
             ========================================== */}
          {relatedItems.length > 0 && (
            <section className="related-materials-section">
              <div className="section-header-left">
                <span className="section-subtitle">RELATED MATERIALS</span>
                <h2 className="section-title">함께 보면 좋은 추천 자재</h2>
                <div className="header-bar-left"></div>
              </div>

              <div className="related-materials-grid">
                {relatedItems.map((rItem, idx) => {
                  let rLine = rItem.line || "";
                  let rColor = rItem.name || "";
                  if (rColor.startsWith(rLine)) {
                    rColor = rColor.replace(rLine, "").trim();
                  }
                  const rDisplayName = rItem.brand === '이건'
                    ? `이건마루 ${rLine} ${rColor}`.replace(/\s+/g, ' ').trim()
                    : rItem.name;

                  return (
                    <div 
                      key={rItem.id || idx} 
                      className="related-item-card"
                      onClick={() => navigate(`/materials/${rItem.id}`)}
                    >
                      <div className="related-thumb-box">
                        <ProductImage 
                          src={rItem.thumbnail} 
                          alt={rItem.name} 
                          className="related-thumb-img"
                        />
                      </div>
                      <div className="related-info-box">
                        <span className="related-brand">{rItem.brand === '이건' ? '이건마루' : rItem.brand}</span>
                        <h4 className="related-name">{rDisplayName}</h4>
                        {rItem.brand === '이건' ? (
                          <p className="related-line" style={{ fontSize: '11px', color: 'var(--point-gold)', fontWeight: '600', margin: '4px 0' }}>{rItem.line}</p>
                        ) : (
                          <p className="related-code">{rItem.code}</p>
                        )}
                        <p className="related-specs">{rItem.size || "규격 별도문의"}</p>
                        <div className="btn-related-link">
                          자세히 보기 <ChevronRight size={14} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        </div>
      </div>

      {/* ==========================================
         4. Fixed Bottom CTA Bar (Mobile Viewports Only)
         ========================================== */}
      <div className="mobile-cta-fixed-bar">
        <div className="mobile-cta-summary-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 4px', fontSize: '13px' }}>
          <span style={{ color: 'var(--text-muted)' }}>선택 수량: <strong style={{ color: 'var(--primary)' }}>{qty} {getProductUnit(item)}</strong></span>
          <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>예상금액 (부가세 포함): <strong style={{ color: 'var(--point-gold)', fontSize: '16px', fontWeight: '800' }}>{displayedPrice > 0 ? (displayedPrice * (parseInt(qty, 10) || 1)).toLocaleString() + '원' : '견적문의'}</strong></span>
        </div>
        <div className="mobile-cta-sub-row">
          <button className="mobile-cta-sub-btn" onClick={handleEstimate}>
            <FileText size={13} /> 견적문의
          </button>
          <a href="tel:02-487-9775" className="mobile-cta-sub-btn">
            <Phone size={13} /> 전화문의
          </a>
          <a href={KAKAO_CHAT_URL} target="_blank" rel="noopener noreferrer" className="mobile-cta-sub-btn mobile-cta-kakao">
            카톡 문의
          </a>
        </div>
        <div className="mobile-cta-main-row">
          {isSoldOut ? (
            <button className="mobile-cta-main-btn btn-soldout-mobile" disabled>
              일시 품절 (구매 불가)
            </button>
          ) : isDirectPricingCategory(item) ? (
            <>
              <button className="mobile-cta-main-btn btn-cart" onClick={handleAddToCart}>
                장바구니 담기
              </button>
              <button className="mobile-cta-main-btn btn-buy" onClick={handleDirectBuy}>
                바로구매
              </button>
            </>
          ) : (
            <button className="mobile-cta-main-btn btn-buy" onClick={handleInstallationConsult} style={{ width: '100%', backgroundColor: 'var(--point-gold)', borderColor: 'var(--point-gold)' }}>
              견적 및 단가 문의하기
            </button>
          )}
        </div>
      </div>

      {/* 장바구니 담기 완료 팝업 모달 */}
      {showCartModal && (
        <div className="cart-confirm-modal-overlay">
          <div className="cart-confirm-modal">
            <h3>장바구니에 담았습니다.</h3>
            <p>선택하신 자재가 장바구니에 정상적으로 보관되었습니다.</p>
            <div className="modal-actions">
              <button className="btn-modal-shopping" onClick={() => setShowCartModal(false)}>
                계속 쇼핑하기
              </button>
              <button className="btn-modal-cart" onClick={() => {
                setShowCartModal(false);
                navigate("/cart");
              }}>
                장바구니로 이동
              </button>
            </div>
          </div>
        </div>
      )}


      {/* 갤러리 메인 이미지 확대 라이트박스 모달 */}
      {isGalleryLightboxOpen && productImages[selectedImageIndex] && (
        <ImageLightboxModal
          imageUrl={productImages[selectedImageIndex]}
          altText={`${displayName || item?.name || '제품'} 상세 확대${productImages[selectedImageIndex]?.startsWith('/images/deco-grids/uni/') ? previewLabel(productImages[selectedImageIndex]) : ''}`}
          caption={productImages[selectedImageIndex]?.startsWith('/images/deco-grids/uni/') ? previewLabel(productImages[selectedImageIndex]).replace(/^ · /, '') : ''}
          onClose={() => setIsGalleryLightboxOpen(false)}
        />
      )}
    </MainLayout>
  );
}
