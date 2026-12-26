import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'.',testMatch:'reorder.spec.mjs',timeout:25000,
 use:{baseURL:'http://127.0.0.1:4148',browserName:'chromium',headless:true},
 webServer:{command:'npx vite --config tests/reorder-qa/vite.config.mjs',url:'http://127.0.0.1:4148/tests/reorder-qa/',timeout:120000,cwd:process.cwd()},
 reporter:'line'
});
