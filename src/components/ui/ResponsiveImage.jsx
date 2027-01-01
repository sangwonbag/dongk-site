import React, { useState } from 'react';
import { getResponsiveImageProps } from '../../utils/responsiveImage';

/** An ordinary img, with responsive delivery and one same-source fallback. */
export default function ResponsiveImage({
  src, srcSet, sizes, widths, quality = 85, optimize = true, onError,
  decoding = 'async', ...props
}) {
  const [attempt, setAttempt] = useState({ source: src, failed: false });
  const useOriginal = attempt.source === src && attempt.failed;
  if (attempt.source !== src) setAttempt({ source: src, failed: false });
  // Existing, explicitly supplied variants (e.g. case photos) stay in use.
  const responsive = !useOriginal && !srcSet && optimize
    ? getResponsiveImageProps(src, { widths, sizes, quality }) : { src };
  const selectedSrcSet = useOriginal ? undefined : (srcSet || responsive.srcSet);
  const canRetryOriginal = !useOriginal && (responsive.src !== src || Boolean(selectedSrcSet));

  return <img
    {...props}
    src={responsive.src}
    srcSet={selectedSrcSet}
    sizes={selectedSrcSet ? (sizes || responsive.sizes) : undefined}
    decoding={decoding}
    onError={event => {
      if (canRetryOriginal) {
        // Remove srcset before changing src so the browser cannot reselect the
        // failed variant. Never blacklist a valid original on optimizer failure.
        event.currentTarget.removeAttribute('srcset');
        event.currentTarget.removeAttribute('sizes');
        event.currentTarget.src = src;
        setAttempt({ source: src, failed: true });
        return;
      }
      onError?.(event);
    }}
  />;
}
