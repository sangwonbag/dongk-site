import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

// Preserve the reviewed originals, including the large House catalogue, byte for byte.
// Parts stay outside public; only complete, verified PDFs are copied by Vite.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assets = JSON.parse(readFileSync(new URL('./lxCatalogAssets.json', import.meta.url), 'utf8'));
for (const asset of assets) {
  const pdf = Buffer.concat(asset.parts.map(part => readFileSync(resolve(root, part))));
  if (pdf.length !== asset.bytes || createHash('sha256').update(pdf).digest('hex') !== asset.sha256 ||
      !pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    throw new Error(`Invalid LX PDF: ${asset.id}`);
  }
  const output = resolve(root, asset.output);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, pdf);
}
console.log(`Assembled ${assets.length} verified LX catalogues.`);
