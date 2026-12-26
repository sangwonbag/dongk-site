import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir:".", testMatch:"customer.spec.mjs", timeout:30000,
  use:{ baseURL:"http://127.0.0.1:4152", browserName:"chromium", headless:true },
  webServer:{ command:"npx vite --config tests/customer-qa/vite.config.mjs", url:"http://127.0.0.1:4152/tests/customer-qa/", timeout:120000, cwd:process.cwd() },
  reporter:"line"
});
