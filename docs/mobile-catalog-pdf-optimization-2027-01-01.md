# Mobile catalogue PDF optimization

The samplebook cards now offer a verified fast-view copy plus an explicit high-quality original. Both remain 48px touch targets on mobile. Existing book IDs, original PDF URLs, catalogue destinations and image-page viewers are unchanged. The shared NOX LVT catalogue remains labelled as a combined catalogue.

Fourteen source files larger than 10 MB, used by seventeen samplebooks, total 523,707,203 bytes. Their fast copies total 364,375,903 bytes (30.4% less download data). The largest House catalogue falls from 125,832,087 to 54,318,599 bytes. The originals remain available, so this reduces the default download size rather than the site's total stored assets.

## Quality and web delivery

- LX's nine copies recompress eligible large photographs at JPEG quality 90, with a target of 180 effective dpi and 4:4:4 chroma. Existing CMYK/YCCK, RGB and grayscale spaces are retained. Small images, masks, special profiles and images that would grow are preserved. Pages are never rasterized.
- Four Dongwha PDFs and the shared NOX PDF use lossless cleanup and linearization only; their image samples are unchanged. Several already-compressed originals show little total byte reduction but now support fast web view.
- All copies are linearized. LX originals already supported this; it is retained after recompression. The five additional originals gain it. This allows compatible PDF viewers to request the first page before the full download. Actual load time depends on the browser and connection.
- All 398 pages retain exact text, vector paths, links, dimensions, decoded page drawing streams and embedded font bytes. Every page renders, and linearization preserves the optimized page pixels. NOX's final page was additionally compared in both fresh-page and sequential-page render order because the renderer's sampling cache affects both original and final equally.
- Representative wood/stone photographs and small print were visually compared at 200%. All fourteen first pages were also rendered with Poppler. The source files' SHA-256 values remain unchanged.

`scripts/optimizedCatalogAssets.json` records each original's URL/hash, optimized size/hash, page count and method. Ten-MiB binary parts live in `catalog-parts/optimized`. `assembleOptimizedCatalogs.mjs` validates and rebuilds the exact reviewed PDFs before Vite copies public assets. Optimization is performed offline, not during deployment.

## Verification

The catalogue tests check real binary part hashes and all seventeen book mappings, original fallback, safe paths, matching page counts, both anchors and event isolation. Vite compilation and its fourteen generated PDF hashes pass. Responsive browser checks at 320px and 390px show no button text overflow and preserve 48px touch targets; the fast PDF link opens its expected address. These are viewport checks, not physical-device timing tests.

Reference: [pikepdf linearization](https://pikepdf.readthedocs.io/en/latest/api/main.html#pikepdf.Pdf.save).
