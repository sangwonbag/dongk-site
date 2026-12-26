import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
const isolated = fileURLToPath(new URL('./mockOperator.js', import.meta.url));
export default defineConfig({
  optimizeDeps: {entries: ['tests/admin-qa/index.html']},
  plugins: [react()],
  resolve: { alias: [
    {find:'../../contexts/InquiryAccessContext',replacement:isolated},
    {find:'../../services/inquiryQuoteService',replacement:isolated}
  ] },
  server: { host:'127.0.0.1', port:4151, strictPort:true }
});
