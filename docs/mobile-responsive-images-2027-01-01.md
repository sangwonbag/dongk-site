# Mobile image delivery

Product cards, samplebook covers and filmstrip thumbnails, product detail previews/thumbnails, home banners and case-photo cards now request responsive image sizes. Original asset files, gallery/lightbox URLs, samplebook page images and PDF links are unchanged.

`ResponsiveImage` uses the existing Vercel deployment's native `/_vercel/image` endpoint. The browser chooses a width from `srcset` using the layout's `sizes` and pixel density. WebP quality is 85 for cards/thumbnails and 90 for the home banner and product detail preview. Existing case-photo 400/800 variants remain in use. Local development continues to request originals. Only public raster paths, the current public materials bucket and immutable image paths in this site's GitHub repository are eligible; signed URLs, query strings, SVG/GIF and unrelated origins bypass optimization.

If an optimized candidate fails, its `srcset` is removed and the same original is retried. The existing product candidate/error-placeholder handler runs only if that original also fails. A changed image resets the attempt state. This prevents an optimizer outage from marking valid original product images as broken.

Vercel caches transformations, with a configured minimum of one day. Source files bundled with the deployment are content-aware; version remote image URLs when replacing their bytes. The limited widths/qualities prevent unconstrained variants. Source files and their public access permissions are unchanged.

The hidden initial product/guide HTML snapshots load images lazily, so startup does not also download a full-size original before React displays the responsive preview. Their original URLs and search metadata remain intact.

Validation: 43 tests cover allowed sources, URL encoding, Vercel configuration, actual production/development React SSR, PDF anchors, startup snapshots and existing catalogue/product behavior. The SEO path expectation uses the host platform's path separator. A real browser fixture deliberately returns HTTP 503 for optimization: valid originals load without reporting product errors, missing originals report exactly one error, and switching images resets and retries correctly. Representative resized wood grain, covers and text banners were compared against lossless resized references. File savings depend on each source and selected width; these are not physical-device speed measurements.

References: [Vercel image configuration](https://vercel.com/docs/project-configuration/vercel-json#images), [image transformation and caching](https://vercel.com/docs/image-optimization).
