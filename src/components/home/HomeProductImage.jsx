import React, { lazy, Suspense, useState } from 'react';
import ResponsiveImage from '../ui/ResponsiveImage';
import OptionalContentBoundary from '../ui/OptionalContentBoundary';
import '../ui/ProductImage.css';

// Homepage cards already contain verified image URLs. The full catalogue image
// resolver is only needed if both the responsive URL and its original fail.
const CatalogProductImage = lazy(() => import('../ui/ProductImage'));

function ImagePlaceholder() {
  return <div className="product-image-fallback-container">
    <div className="product-image-placeholder">이미지 준비중</div>
  </div>;
}

export default function HomeProductImage({ src, product, alt, priority = false, sizes, widths }) {
  const [state, setState] = useState({ source: src, loaded: false, failed: false });
  const current = state.source === src ? state : { source: src, loaded: false, failed: false };
  if (state.source !== src) setState(current);

  if (!src || current.failed) {
    return <OptionalContentBoundary key={src} fallback={<ImagePlaceholder />}>
      <Suspense fallback={<ImagePlaceholder />}>
        <CatalogProductImage src={src} product={product} alt={alt} fit="cover"
          priority={priority} sizes={sizes} widths={widths} />
      </Suspense>
    </OptionalContentBoundary>;
  }

  return <div className="product-image-container"
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden' }}>
    <div className="product-image-wrapper">
      {!current.loaded && <div className="product-image-skeleton" aria-hidden="true" />}
      <ResponsiveImage key={src} src={src} alt={alt || '상품 이미지'} sizes={sizes} widths={widths}
        className={current.loaded ? 'is-loaded' : 'is-loading'}
        loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'}
        onLoad={() => setState({ source: src, loaded: true, failed: false })}
        onError={() => setState({ source: src, loaded: false, failed: true })}
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center',
          padding: 0, boxSizing: 'border-box', display: 'block' }} />
    </div>
  </div>;
}
