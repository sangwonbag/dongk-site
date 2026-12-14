import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';

// Reassemble large catalogues before Vite copies public assets.
const files = {
  "public/samplebook-assets/maru/dongwha-maru-jin-teramax-d5e37af7.pdf": {
    "parts": [
      "catalog-parts/dongwha-maru-jin-teramax-d5e37af7.0.part",
      "catalog-parts/dongwha-maru-jin-teramax-d5e37af7.1.part",
      "catalog-parts/dongwha-maru-jin-teramax-d5e37af7.2.part"
    ],
    "sha": "d5e37af7f3895636114e1b4772f0e93df5d2ca18",
    "len": 28112103
  },
  "public/samplebook-assets/maru/dongwha-maru-texture-72f83a2f.pdf": {
    "parts": [
      "catalog-parts/dongwha-maru-texture-72f83a2f.0.part",
      "catalog-parts/dongwha-maru-texture-72f83a2f.1.part",
      "catalog-parts/dongwha-maru-texture-72f83a2f.2.part"
    ],
    "sha": "72f83a2fc3dd9e2ded5906fd297db6719cd7da46",
    "len": 22502065
  },
  "public/samplebook-assets/maru/dongwha-maru-ganghwa-3c6bce3a.pdf": {
    "parts": [
      "catalog-parts/dongwha-maru-ganghwa-3c6bce3a.0.part",
      "catalog-parts/dongwha-maru-ganghwa-3c6bce3a.1.part",
      "catalog-parts/dongwha-maru-ganghwa-3c6bce3a.2.part"
    ],
    "sha": "3c6bce3a03615310ca4cc5b2fe0ab8878f03e490",
    "len": 21832112
  },
  "public/samplebook-assets/maru/igun-largo-48184312.pdf": {
    "parts": [
      "catalog-parts/igun-largo-48184312.0.part",
      "catalog-parts/igun-largo-48184312.1.part",
      "catalog-parts/igun-largo-48184312.2.part"
    ],
    "sha": "48184312da5c301a7b551755b1ff84b36eb8d7fe",
    "len": 28372648
  },
  "public/samplebook-assets/maru/igun-collection-2bbe70be.pdf": {
    "parts": [
      "catalog-parts/igun-collection-2bbe70be.0.part",
      "catalog-parts/igun-collection-2bbe70be.1.part",
      "catalog-parts/igun-collection-2bbe70be.2.part",
      "catalog-parts/igun-collection-2bbe70be.3.part",
      "catalog-parts/igun-collection-2bbe70be.4.part",
      "catalog-parts/igun-collection-2bbe70be.5.part",
      "catalog-parts/igun-collection-2bbe70be.6.part",
      "catalog-parts/igun-collection-2bbe70be.7.part",
      "catalog-parts/igun-collection-2bbe70be.8.part"
    ],
    "sha": "2bbe70bee4742116b924b488aa6a34461620d450",
    "len": 80817888
  }
};
for (const [path, { parts, sha, len }] of Object.entries(files)) {
  const pdf = Buffer.concat(parts.map(part => readFileSync(part)));
  const hash = createHash('sha1').update('blob ' + pdf.length + '\0').update(pdf).digest('hex');
  if (pdf.length !== len || hash !== sha) throw new Error('Invalid PDF: ' + path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, pdf);
}
