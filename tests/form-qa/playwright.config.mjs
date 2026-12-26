import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir:".", testMatch:"form.spec.mjs", timeout:30000,
  use:{ baseURL:"http://127.0.0.1:4154", browserName:"chromium", headless:true },
  webServer:{ command:"npx vite --config tests/form-qa/vite.config.mjs", url:"http://127.0.0.1:4154/tests/form-qa/", timeout:120000, cwd:process.cwd() },
  reporter:"line"
});
