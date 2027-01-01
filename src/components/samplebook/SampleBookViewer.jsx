import React, { useEffect, useState, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, ZoomIn, ZoomOut, Search, FileText, X } from "lucide-react";
import { safeEncodeURI, getSampleBookTarget, openCatalogWindow, getAutoMatchedCover } from "../../utils/samplebookResolver";
import { getComputedBrand } from "../../utils/brandUtils";
import { OFFICE_PHONE } from "../../constants/contact";
import ResponsiveImage from "../ui/ResponsiveImage";
import "./SampleBookViewer.css";

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;
const ZOOM_STEP = 0.5;

function clampZoom(val) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(val * 100) / 100));
}

function getTouchDistance(t1, t2) {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export default function SampleBookViewer({ book, onClose }) {
  const [currentPage, setCurrentPage] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);

  const filmstripRef = useRef(null);
  const viewerRootRef = useRef(null);
  const stageWrapperRef = useRef(null);

  // Touch gesture state (swipe & pinch-to-zoom)
  const touchStateRef = useRef({
    startX: 0,
    startY: 0,
    isPinching: false,
    initialPinchDist: 0,
    initialPinchZoom: 1,
    lastTapTime: 0,
  });

  const hasPages = Boolean(book?.pages && Array.isArray(book.pages) && book.pages.length > 0);
  const totalPages = hasPages ? book.pages.length : 0;

  // Reset page & zoom when book changes
  const [prevBookId, setPrevBookId] = useState(book?.id);
  if (book?.id !== prevBookId) {
    setPrevBookId(book?.id);
    setCurrentPage(0);
    setZoomScale(1);
  }

  // Scroll active thumbnail into center view
  useEffect(() => {
    if (!hasPages || !filmstripRef.current) return;
    const thumbEl = filmstripRef.current.children[currentPage];
    if (thumbEl) {
      thumbEl.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [currentPage, hasPages]);

  // Preload adjacent pages for instant page switching
  useEffect(() => {
    if (!hasPages) return;
    const preload = (idx) => {
      if (idx >= 0 && idx < totalPages) {
        const img = new Image();
        img.src = safeEncodeURI(book.pages[idx]);
      }
    };
    preload(currentPage + 1);
    preload(currentPage - 1);
  }, [currentPage, hasPages, totalPages, book]);

  // Sync native browser fullscreen state (graceful when API unsupported)
  useEffect(() => {
    const handleFsChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
      setIsNativeFullscreen(Boolean(fsEl));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    document.addEventListener("webkitfullscreenchange", handleFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFsChange);
      document.removeEventListener("webkitfullscreenchange", handleFsChange);
    };
  }, []);

  const exitNativeFullscreenSafe = useCallback(() => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch {
      // ignore unsupported environments
    }
  }, []);

  const handleToggleNativeFullscreen = useCallback(() => {
    const el = viewerRootRef.current;
    if (!el) return;
    try {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl) {
        exitNativeFullscreenSafe();
      } else if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } catch {
      // Fallback: viewer is already rendered as CSS 100% x 100dvh fullscreen
    }
  }, [exitNativeFullscreenSafe]);

  const handleCloseViewer = useCallback(() => {
    exitNativeFullscreenSafe();
    onClose();
  }, [exitNativeFullscreenSafe, onClose]);

  // Navigation handlers
  const handlePrev = useCallback(() => {
    setCurrentPage((prev) => {
      if (prev > 0) {
        setZoomScale(1);
        return prev - 1;
      }
      return prev;
    });
  }, []);

  const handleNext = useCallback(() => {
    setCurrentPage((prev) => {
      if (prev < totalPages - 1) {
        setZoomScale(1);
        return prev + 1;
      }
      return prev;
    });
  }, [totalPages]);

  const handleZoomIn = useCallback(() => {
    setZoomScale((prev) => clampZoom(prev + ZOOM_STEP));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomScale((prev) => clampZoom(prev - ZOOM_STEP));
  }, []);

  const handleToggleZoom = useCallback(() => {
    setZoomScale((prev) => (prev > 1.05 ? 1 : 2));
  }, []);

  // Lock background body scroll & preserve exact scroll position on exit
  useEffect(() => {
    const savedScrollY = window.scrollY;
    const origOverflow = document.body.style.overflow;
    const origTouchAction = document.body.style.touchAction;
    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        handleCloseViewer();
      } else if (hasPages) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          handlePrev();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          handleNext();
        } else if (e.key === "+" || e.key === "=") {
          e.preventDefault();
          handleZoomIn();
        } else if (e.key === "-") {
          e.preventDefault();
          handleZoomOut();
        } else if (e.key === "0") {
          e.preventDefault();
          setZoomScale(1);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = origOverflow;
      document.body.style.touchAction = origTouchAction;
      window.removeEventListener("keydown", handleKeyDown);
      window.scrollTo(0, savedScrollY);
    };
  }, [handleCloseViewer, hasPages, handlePrev, handleNext, handleZoomIn, handleZoomOut]);

  // Mobile Touch Gestures: Swipe left/right for page turn & 2-finger Pinch-to-Zoom
  const handleTouchStart = (e) => {
    const ts = touchStateRef.current;
    if (e.touches.length === 2) {
      ts.isPinching = true;
      ts.initialPinchDist = getTouchDistance(e.touches[0], e.touches[1]);
      ts.initialPinchZoom = zoomScale;
      return;
    }
    if (e.touches.length === 1) {
      ts.isPinching = false;
      ts.startX = e.touches[0].clientX;
      ts.startY = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e) => {
    const ts = touchStateRef.current;
    if (ts.isPinching && e.touches.length === 2 && ts.initialPinchDist > 0) {
      e.preventDefault();
      const currentDist = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = currentDist / ts.initialPinchDist;
      setZoomScale(clampZoom(ts.initialPinchZoom * ratio));
    }
  };

  const handleTouchEnd = (e) => {
    const ts = touchStateRef.current;
    if (ts.isPinching) {
      if (e.touches.length < 2) {
        ts.isPinching = false;
      }
      return;
    }

    if (e.changedTouches.length === 1) {
      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const dx = endX - ts.startX;
      const dy = endY - ts.startY;

      // Horizontal swipe page navigation when not zoomed in
      if (zoomScale <= 1.05 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) {
          handleNext();
        } else {
          handlePrev();
        }
        return;
      }

      // Double tap to zoom toggle
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        const now = Date.now();
        if (now - ts.lastTapTime < 280) {
          handleToggleZoom();
          ts.lastTapTime = 0;
        } else {
          ts.lastTapTime = now;
        }
      }
    }
  };

  if (!book) return null;

  const target = getSampleBookTarget(book);
  const brandName = getComputedBrand(book);
  const autoCover = getAutoMatchedCover(book);
  const coverSrc = book.cover || autoCover ? safeEncodeURI(book.cover || autoCover) : null;

  const handleOpenCatalog = () => {
    if (target.url) {
      openCatalogWindow(target.url);
    }
  };

  // 1. Multi-Page Full-Screen Reader Mode (100% x 100dvh default on PC & Mobile)
  if (hasPages) {
    const curPageUrl = safeEncodeURI(book.pages[currentPage]);
    const isZoomed = zoomScale > 1.05;

    return (
      <div
        ref={viewerRootRef}
        className="sb-viewer-overlay is-fullscreen-default"
        role="dialog"
        aria-modal="true"
        aria-label={`${brandName} ${book.title} 샘플북 뷰어`}
      >
        <div className="sb-viewer-modal is-pages-mode is-fullscreen">
          {/* Fixed Top Header Bar */}
          <header className="sb-viewer-header">
            <div className="sb-viewer-header-info">
              <span className="sb-viewer-brand">{brandName}</span>
              <h3 className="sb-viewer-title">{book.title}</h3>
              <span className="sb-viewer-pages-badge">
                {currentPage + 1} / {totalPages}
              </span>
            </div>

            <div className="sb-viewer-header-actions">
              <Link
                to={`/materials?category=${encodeURIComponent(book.category || "")}&brand=${encodeURIComponent(brandName)}`}
                className="sb-header-tool-btn"
                title="관련 자재 찾기"
                onClick={handleCloseViewer}
              >
                <Search size={15} />
                <span>자재찾기</span>
              </Link>

              <Link
                to="/estimate/request"
                className="sb-header-tool-btn highlight"
                title="견적 문의하기"
                onClick={handleCloseViewer}
              >
                <FileText size={15} />
                <span>견적문의</span>
              </Link>

              <div className="sb-zoom-controls" role="group" aria-label="이미지 확대 및 축소">
                <button
                  type="button"
                  className="sb-header-icon-btn"
                  onClick={handleZoomOut}
                  disabled={zoomScale <= MIN_ZOOM}
                  title="축소 (-)"
                  aria-label="축소"
                >
                  <ZoomOut size={17} />
                </button>
                <button
                  type="button"
                  className="sb-zoom-level-btn"
                  onClick={() => setZoomScale(1)}
                  title="100% 원본 맞춤"
                  aria-label={`현재 배율 ${Math.round(zoomScale * 100)}%`}
                >
                  {Math.round(zoomScale * 100)}%
                </button>
                <button
                  type="button"
                  className="sb-header-icon-btn"
                  onClick={handleZoomIn}
                  disabled={zoomScale >= MAX_ZOOM}
                  title="확대 (+)"
                  aria-label="확대"
                >
                  <ZoomIn size={17} />
                </button>
              </div>

              <button
                type="button"
                className="sb-header-icon-btn"
                onClick={handleToggleNativeFullscreen}
                title={isNativeFullscreen ? "브라우저 전체화면 해제" : "브라우저 전체화면 전환"}
                aria-label={isNativeFullscreen ? "브라우저 전체화면 해제" : "브라우저 전체화면 전환"}
              >
                {isNativeFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>

              <button
                type="button"
                className="sb-close-btn"
                onClick={handleCloseViewer}
                title="닫기 (ESC)"
                aria-label="닫기"
              >
                <X size={18} />
              </button>
            </div>
          </header>

          {/* Main Full-Bleed Viewer Stage */}
          <div
            className="sb-page-viewer-stage"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <button
              type="button"
              className="sb-nav-arrow-btn left"
              onClick={handlePrev}
              disabled={currentPage === 0}
              aria-label="이전 페이지"
            >
              <ChevronLeft size={32} />
            </button>

            <div
              ref={stageWrapperRef}
              className={`sb-page-image-wrapper ${isZoomed ? "zoomed" : ""}`}
            >
              <img
                src={curPageUrl}
                alt={`${brandName} ${book.title} ${currentPage + 1}페이지`}
                className="sb-current-page-img"
                style={
                  isZoomed
                    ? {
                        width: `${Math.round(zoomScale * 100)}%`,
                        maxWidth: "none",
                        maxHeight: "none",
                        height: "auto",
                      }
                    : undefined
                }
                loading="eager"
                decoding="async"
                draggable={false}
                onClick={handleToggleZoom}
              />
            </div>

            <button
              type="button"
              className="sb-nav-arrow-btn right"
              onClick={handleNext}
              disabled={currentPage === totalPages - 1}
              aria-label="다음 페이지"
            >
              <ChevronRight size={32} />
            </button>
          </div>

          {/* Centered Bottom Thumbnail Strip */}
          <footer className="sb-filmstrip-bar">
            <div className="sb-filmstrip-scroll-container">
              <div className="sb-filmstrip-scroll" ref={filmstripRef}>
                {book.pages.map((pageUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`sb-thumb-item ${idx === currentPage ? "active" : ""}`}
                    onClick={() => {
                      setCurrentPage(idx);
                      setZoomScale(1);
                    }}
                    title={`${idx + 1}페이지로 이동`}
                    aria-label={`${idx + 1}페이지로 이동`}
                    aria-current={idx === currentPage ? "page" : undefined}
                  >
                    <ResponsiveImage
                      src={safeEncodeURI(pageUrl)}
                      sizes="52px"
                      widths={[96, 192]}
                      alt={`${idx + 1}페이지 썸네일`}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="sb-thumb-page-num">{idx + 1}</span>
                  </button>
                ))}
              </div>
            </div>
          </footer>
        </div>
      </div>
    );
  }

  // 2. Standard Single Cover Modal Mode (for external/unverified catalog notice)
  return (
    <div className="sb-viewer-overlay" onClick={handleCloseViewer} role="dialog" aria-modal="true">
      <div className="sb-viewer-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sb-viewer-header">
          <div className="sb-viewer-header-info">
            <span className="sb-viewer-brand">{brandName}</span>
            <h3 className="sb-viewer-title">{book.title}</h3>
          </div>
          <button type="button" className="sb-close-btn" onClick={handleCloseViewer} aria-label="닫기">
            <X size={18} />
          </button>
        </div>

        <div className="sb-viewer-modal-body">
          <div className="sb-viewer-card-preview">
            {coverSrc ? (
              <ResponsiveImage
                src={coverSrc}
                sizes="(max-width: 640px) 140px, 200px"
                widths={[256, 384, 640, 828]}
                alt={book.title}
                className="sb-viewer-cover-img"
                decoding="async"
                style={{ objectFit: book.coverFit || undefined }}
              />
            ) : (
              <div className="sb-viewer-cover-placeholder">
                <span className="sb-viewer-placeholder-brand">{brandName}</span>
                <span className="sb-viewer-placeholder-title">{book.title}</span>
              </div>
            )}
          </div>

          <div className="sb-viewer-details">
            <div className="sb-viewer-meta">
              <span className="sb-viewer-category-tag">{book.category}</span>
              {book.materialType && (
                <span className="sb-viewer-material-tag">{book.materialType}</span>
              )}
              {!target.isVerified && (
                <span className="sb-viewer-status-badge unverified">샘플북 확인 중</span>
              )}
            </div>

            <h2 className="sb-viewer-product-title">{book.title}</h2>
            <p className="sb-viewer-product-desc">
              {book.description || `${brandName} ${book.category} 샘플북`}
            </p>

            {target.isVerified ? (
              <div className="sb-viewer-notice-box verified">
                <div className="sb-notice-header">
                  <span className="sb-notice-icon">✓</span>
                  <strong>샘플북 열람 안내</strong>
                </div>
                <p className="sb-notice-desc">
                  제조사({target.provider})에서 직접 제공하는 공식 웹 뷰어로 이동하여 고해상도 샘플북과 제품 스펙을 열람하실 수 있습니다.
                </p>
                <div className="sb-viewer-actions">
                  <button type="button" className="sb-modal-btn primary" onClick={handleOpenCatalog}>
                    공식 카탈로그 새 창 열기 ↗
                  </button>
                  <Link
                    to={`/materials?category=${encodeURIComponent(book.category || "")}&brand=${encodeURIComponent(brandName)}`}
                    className="sb-modal-btn secondary"
                    onClick={handleCloseViewer}
                  >
                    관련 자재 찾기
                  </Link>
                </div>
              </div>
            ) : (
              <div className="sb-viewer-notice-box unverified">
                <div className="sb-notice-header">
                  <span className="sb-notice-icon info">ℹ</span>
                  <strong>공식 카탈로그 확인 중 안내</strong>
                </div>
                <p className="sb-notice-desc">
                  본 제품은 제조사에서 별도 온라인 웹 뷰어를 제공하지 않거나 최신 개정판 카탈로그를 준비 중인 품목입니다.
                </p>
                <p className="sb-notice-sub">
                  실물 샘플북 확인이나 자재 스펙 상담이 필요하신 고객님께서는 동경바닥재 고객센터로 문의해 주시기 바랍니다.
                </p>
                <div className="sb-viewer-actions">
                  <a href={`tel:${OFFICE_PHONE}`} className="sb-modal-btn gold">
                    📞 고객센터 문의 ({OFFICE_PHONE})
                  </a>
                  <Link
                    to={`/materials?category=${encodeURIComponent(book.category || "")}&brand=${encodeURIComponent(brandName)}`}
                    className="sb-modal-btn secondary"
                    onClick={handleCloseViewer}
                  >
                    관련 자재 찾기
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
