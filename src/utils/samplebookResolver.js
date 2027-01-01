let imageManifestCache = null;
async function getImageManifest() {
    if (imageManifestCache) return imageManifestCache;
    try {
        const mod = await import("../data/imageManifest");
        imageManifestCache = mod.imageManifest || {};
    } catch {
        imageManifestCache = {};
    }
    return imageManifestCache;
}

/**
 * 샘플북 커버 이미지를 자동 매칭하는 유틸리티
 */

const normalize = (str) => str ? str.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() : "";

// samplebooks 폴더의 이미지들을 재귀적으로 eager 로딩 (Thumbnail_image 폴더 제외)
const sampleBookImages = typeof import.meta.glob === 'function'
    ? import.meta.glob(['/samplebook-assets/**/*.{jpg,jpeg,png,webp}', '!/samplebook-assets/Thumbnail_image/**'], { eager: true })
    : {};

// 이미지 파일명 목록 추출
const imageFiles = Object.entries(sampleBookImages).map(([path]) => {
    return {
        path: path,
        filename: path.split('/').pop()
    };
});

/**
 * 안전한 URI 인코딩 유틸리티 (한글, 공백, 특수문자 안전 처리)
 */
export const safeEncodeURI = (url) => {
    if (!url) return "";
    if (url.startsWith("http://") || url.startsWith("https://")) return url;
    // 이미 encodeURI가 되었는지 확인 후 아니면 인코딩
    try {
        const decoded = decodeURIComponent(url);
        return encodeURI(decoded);
    } catch {
        return encodeURI(url);
    }
};

/**
 * 샘플북 커버 이미지를 자동 매칭하는 유틸리티
 * @param {Object} book 샘플북 객체
 * @returns {string|null} 매칭된 이미지 경로 또는 null
 */
export const getAutoMatchedCover = (book) => {
    if (!book) return null;
    if (book.cover) return safeEncodeURI(book.cover);

    // 1. Manifest에서 ID 또는 제목으로 매칭 시도 (캐시된 경우 사용)
    if (imageManifestCache) {
        const keys = [book.id, book.title, book.name].filter(Boolean).map(normalize);
        for (const key of keys) {
            const entry = imageManifestCache[key];
            if (entry) {
                const path = entry.thumbnail || entry.cover;
                if (path) {
                    if (path.startsWith('http') || path.startsWith('/')) return safeEncodeURI(path);
                    return `https://ymoshkaiwvnmhhcglpjj.supabase.co/storage/v1/object/public/materials/${path}`;
                }
            }
        }
    } else {
        getImageManifest().catch(() => {});
    }

    // 2. 두께 패턴 (x.xT) 기반 매칭 (레거시/폴백)
    const searchText = (book.title || book.name || "");
    const thicknessMatch = searchText.match(/\d+(\.\d+)?T/);

    if (thicknessMatch) {
        const thickness = thicknessMatch[0];
        const matchedImage = imageFiles.find(img => img.filename.includes(thickness));
        if (matchedImage) return safeEncodeURI(matchedImage.path);
    }

    return null;
};

/**
 * 샘플북의 타겟 정보 및 상태를 반환하는 유틸리티
 * 우선순위:
 * 1. 검증된 제조사 공식 E-카탈로그
 * 2. 정상 작동이 확인된 기존 원격 PDF (HTTP/HTTPS)
 * 3. 공식 카탈로그 확인 중 상태 (로컬 PDF 경로는 404 방지를 위해 unverified 처리)
 */

// Only expose newly reviewed PDF links; legacy local paths were often placeholders.
// Existing local PDF + page-viewer records keep their original behavior.
export const getOriginalPdfLink = (book) => {
    if (!book || typeof book.pdf !== "string") return null;
    const reviewed = ["manufacturer_pdf_content", "public_storage_metadata"].includes(book.pdfCheckMethod);
    const hasLegacyOriginal = Number.isInteger(book.pdfPages) && book.pdfPages > 0 &&
        Array.isArray(book.pages) && book.pages.length > 0;
    if (!reviewed && !hasLegacyOriginal) return null;
    const url = safeEncodeURI(book.pdf);
    if (url.startsWith("/") && !url.startsWith("//")) {
        return { url, label: book.pdfLabel || `원본 PDF 보기 (${book.pdfPages}쪽)` };
    }
    try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
        return { url, label: book.pdfLabel || "원본 PDF 보기" };
    } catch {
        return null;
    }
};

// Fast copies must retain the reviewed original's complete page count.
// Accept only root-relative files in the site's dedicated optimized PDF folder.
export const getOptimizedPdfLink = (book) => {
    if (!getOriginalPdfLink(book) ||
        book.pdfOptimizedCheckMethod !== "content_preserving_optimization" ||
        !Number.isSafeInteger(book.pdfOptimizedBytes) || book.pdfOptimizedBytes <= 0 ||
        !Number.isSafeInteger(book.pdfPages) || book.pdfPages <= 0 ||
        !Number.isSafeInteger(book.pdfOptimizedPages) || book.pdfOptimizedPages !== book.pdfPages ||
        typeof book.pdfOptimized !== "string" ||
        book.pdfOptimized !== book.pdfOptimized.trim() ||
        !/^\/samplebook-assets\/optimized\/[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$/.test(book.pdfOptimized)) {
        return null;
    }
    const label = typeof book.pdfOptimizedLabel === "string" && book.pdfOptimizedLabel.trim()
        ? book.pdfOptimizedLabel.trim() : "빠른 PDF 보기";
    return {
        url: book.pdfOptimized,
        label: `${label} (${book.pdfOptimizedPages}쪽 · ${(book.pdfOptimizedBytes / 1_000_000).toFixed(1)}MB)`
    };
};

export const getSampleBookTarget = (book) => {
    if (!book) {
        return {
            isVerified: false,
            status: 'unverified',
            url: null,
            type: 'none',
            provider: '',
            buttonText: '공식 카탈로그 확인 중',
            reason: '샘플북 정보가 없습니다.'
        };
    }

    // 0. 자체 고화질 페이지 뷰어 (로컬/자체 이미지 페이지 제공)
    if (book.pages && Array.isArray(book.pages) && book.pages.length > 0) {
        return {
            isVerified: true,
            status: 'internal_pages',
            url: null,
            type: 'internal_pages',
            provider: book.catalogProvider || book.brand || 'KCC',
            buttonText: `샘플북 열람 (${book.pages.length}p) ↗`,
            reason: null
        };
    }

    // 1. 검증된 제조사 공식 E-카탈로그 또는 공식 PDF
    if (book.catalogStatus === 'verified' && book.catalogUrl) {
        const isPdf = book.catalogType === 'pdf' || String(book.catalogUrl).toLowerCase().endsWith('.pdf');
        return {
            isVerified: true,
            status: 'verified',
            url: book.catalogUrl,
            type: book.catalogType || (isPdf ? 'pdf' : 'external_viewer'),
            provider: book.catalogProvider || book.brand,
            buttonText: isPdf ? 'PDF 카탈로그 보기 ↗' : '공식 카탈로그 보기 ↗',
            reason: null
        };
    }

    // 2. 정상 작동이 확인된 기존 원격 PDF (http/https 원격 주소)
    if (book.pdf && (book.pdf.startsWith('http://') || book.pdf.startsWith('https://'))) {
        return {
            isVerified: true,
            status: 'remote_pdf',
            url: book.pdf,
            type: 'pdf',
            provider: book.brand,
            buttonText: 'PDF 카탈로그 보기 ↗',
            reason: null
        };
    }

    // 3. 공식 카탈로그 확인 중 상태 (로컬 /samplebook-assets/... 경로는 배포서버에 없으므로 404 방지)
    return {
        isVerified: false,
        status: 'unverified',
        url: null,
        type: 'none',
        provider: book.brand,
        buttonText: '공식 카탈로그 확인 중',
        reason: book.unverifiedReason || '제조사 공식 온라인 E-카탈로그 확인 중'
    };
};

/**
 * 팝업 차단 최소화 및 보안 헤더(noopener, noreferrer)를 적용하여 새 창에서 카탈로그 열기
 */
export const openCatalogWindow = (url) => {
    if (!url || typeof window === 'undefined') return false;
    const safeUrl = safeEncodeURI(url);
    window.open(safeUrl, '_blank', 'noopener,noreferrer');
    return true;
};

