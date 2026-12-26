import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir:".",testMatch:"checkout.spec.mjs",timeout:30000,
  use:{baseURL:"http://127.0.0.1:4155",browserName:"chromium",headless:true},
  webServer:{command:"npx vite --config tests/checkout-qa/vite.config.mjs",url:"http://127.0.0.1:4155/tests/checkout-qa/",timeout:120000,cwd:process.cwd()},
  reporter:"line"
});
