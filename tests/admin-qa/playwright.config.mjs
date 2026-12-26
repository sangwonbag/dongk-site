import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'.',testMatch:'admin.spec.mjs',timeout:25000,
  use:{baseURL:'http://127.0.0.1:4151',browserName:'chromium',headless:true},
  webServer:{
    command:'npx vite --config tests/admin-qa/vite.config.mjs',
    url:'http://127.0.0.1:4151/tests/admin-qa/',
    timeout:120000,cwd:process.cwd()
  },
  reporter:'line'
});
