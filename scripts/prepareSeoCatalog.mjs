import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareSeoCatalog } from './lib/seoCatalog.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  // dotenv already exists in this repository; process/CI variables retain priority.
  const { default: dotenv } = await import('dotenv');
  dotenv.config({ path: path.join(rootDir, '.env.local'), quiet: true });
  dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });
} catch (error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
}

prepareSeoCatalog(rootDir).then(snapshot => {
  console.log(`[SEO Catalog] Prepared ${snapshot.publicProductCount} products from ${snapshot.databaseRowCount} database rows; mode=${snapshot.mode}; sha256=${snapshot.catalogHash}`);
}).catch(error => {
  console.error(`[SEO Catalog Error] ${error.message}`);
  process.exitCode = 1;
});
