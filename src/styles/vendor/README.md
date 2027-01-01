# Pretendard 1.3.9 web font stylesheet

`pretendard.css` uses the official variable dynamic subsets. Each Unicode subset
is shared by all font weights; browsers fetch only subsets needed by page text.
The stylesheet is bundled by Vite through `index.html` so there is no separate
third-party stylesheet request on the rendering path.

Upstream stylesheet:
https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css

Upstream SHA-256: `d274380cb7815e92479d38e43dd5b2eef585567091394022a3a2dede048474cb`

Only two CSS changes were made: `Pretendard Variable` is exposed under the
existing CSS family alias `Pretendard`, and font URLs are resolved to absolute,
version-pinned URLs. The 92 Unicode ranges, weight range 45–920 and `swap`
behavior are unchanged. Font binaries are served unchanged by the official
CDN. This preserves existing site font-family declarations.

License: SIL Open Font License 1.1, copied in `PRETENDARD-LICENSE.txt`.
Official documentation: https://github.com/orioncactus/pretendard/tree/v1.3.9
