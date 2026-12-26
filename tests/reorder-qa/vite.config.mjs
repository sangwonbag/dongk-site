import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
export default defineConfig({
  plugins:[react()],
  resolve:{alias:[{find:'../../services/reorderService',replacement:fileURLToPath(new URL('./mockResolver.js',import.meta.url))}]},
  server:{host:'127.0.0.1',port:4148,strictPort:true}
});
