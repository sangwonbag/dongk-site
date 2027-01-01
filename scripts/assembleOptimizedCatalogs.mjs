import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

// Only publish copies whose exact bytes were checked for content and visual quality.
// Manufacturer originals and their existing paths remain available separately.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assets = JSON.parse(readFileSync(new URL('./optimizedCatalogAssets.json', import.meta.url), 'utf8'));
for (const asset of assets) {
  const pdf = Buffer.concat(asset.parts.map(part => readFileSync(resolve(root, part))));
  if (pdf.length !== asset.bytes || createHash('sha256').update(pdf).digest('hex') !== asset.sha256 ||
      !pdf.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
      !pdf.subarray(0, 2048).includes(Buffer.from('/Linearized'))) {
    throw new Error(`Invalid optimized catalogue: ${asset.id}`);
  }
  const output = resolve(root, asset.output);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, pdf);
}
console.log(`Assembled ${assets.length} verified web-optimized catalogues.`);
