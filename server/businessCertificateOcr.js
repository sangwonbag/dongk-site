import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { createCanvas, DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";
import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";
import { detectCertificateType, inspectCertificateText } from "./businessCertificateFormat.js";
const require = createRequire(import.meta.url);
const langPath = join(dirname(require.resolve("@tesseract.js-data/kor")), "4.0.0_best_int");
const pdfPath = dirname(require.resolve("pdfjs-dist/package.json"));
const maxSide = 1900;
async function renderPdf(bytes) {
  globalThis.DOMMatrix ??= DOMMatrix;
  globalThis.ImageData ??= ImageData;
  globalThis.Path2D ??= Path2D;
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: Uint8Array.from(bytes), isEvalSupported: false, enableXfa: false,
    useSystemFonts: false, maxImageSize: 20_000_000,
    cMapUrl: join(pdfPath, "cmaps") + sep, cMapPacked: true, standardFontDataUrl: join(pdfPath, "standard_fonts") + sep,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages < 1 || pdf.numPages > 4) throw new Error("page count");
    const page = await pdf.getPage(1);
    const original = page.getViewport({ scale: 1 });
    if (!(original.width > 0 && original.height > 0)) throw new Error("page size");
    const viewport = page.getViewport({ scale: maxSide / Math.max(original.width, original.height) });
    const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
    await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
    return canvas.toBuffer("image/png");
  } finally { await task.destroy(); }
}
export async function analyzeCertificate(bytes) {
  const type = detectCertificateType(bytes);
  if (!type) return { ok: false, failures: ["file"] };
  let raster;
  try {
    raster = await sharp(type === "pdf" ? await renderPdf(bytes) : bytes, { limitInputPixels: 20_000_000 })
      .rotate().flatten({ background: "#fff" }).resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88 }).toBuffer();
  } catch { return { ok: false, failures: ["unreadable"] }; }
  const worker = await createWorker("kor", 1, { langPath, cacheMethod: "none", logger: () => {} });
  try {
    let best = null;
    for (const psm of [PSM.SINGLE_BLOCK, PSM.AUTO]) {
      await worker.setParameters({ tessedit_pageseg_mode: psm });
      const { data } = await worker.recognize(raster);
      const result = inspectCertificateText(data.text);
      if (result.ok) return result;
      if (!best || result.failures.length < best.failures.length) best = result;
    }
    return best;
  } finally { await worker.terminate(); }
}
