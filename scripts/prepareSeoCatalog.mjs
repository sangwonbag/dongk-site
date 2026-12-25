import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { prepareSeoCatalog, createSeoStatus } from './lib/seoCatalog.mjs';
import { prepareKnowledgeCases } from './lib/knowledgeCases.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  // dotenv already exists in this repository; process/CI variables retain priority.
  const { default: dotenv } = await import('dotenv');
  dotenv.config({ path: path.join(rootDir, '.env.local'), quiet: true });
  dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });
} catch (error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
}

prepareSeoCatalog(rootDir).then(async snapshot => {
  const cases = await prepareKnowledgeCases(rootDir);
  await fs.mkdir(path.join(rootDir,'dist'),{recursive:true});
  await fs.writeFile(path.join(rootDir,'dist','seo-catalog-status.json'),JSON.stringify(createSeoStatus(snapshot,cases))+'\n');
  console.log('[Knowledge] Public case snapshot:', cases.length);
  console.log(`[SEO Catalog] Prepared ${snapshot.publicProductCount} products from ${snapshot.databaseRowCount} database rows; mode=${snapshot.mode}; sha256=${snapshot.catalogHash}`);
}).catch(error => {
  console.error(`[SEO Catalog Error] ${error.message}`);
  process.exitCode = 1;
});
