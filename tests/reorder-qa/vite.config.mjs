import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
const mocked = [
  'services/reorderService', 'services/orderService', 'components/layout/MainLayout',
  'contexts/AuthContext', 'components/seo/SEO', 'components/ui', 'utils/brandUtils', 'utils/decotileUtils'
];
export default defineConfig({
  plugins:[react()],
  optimizeDeps:{entries:['tests/reorder-qa/index.html']},
  resolve:{alias:mocked.map(name=>({find:'../../'+name,replacement:fileURLToPath(new URL('./mockResolver.js',import.meta.url))}))},
  server:{host:'127.0.0.1',port:4148,strictPort:true}
});
