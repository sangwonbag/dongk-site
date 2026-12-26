import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir:".",testMatch:"journey.spec.mjs",timeout:60000,workers:1,retries:0,
  use:{baseURL:"http://127.0.0.1:4157",browserName:"chromium",headless:true},
  webServer:{command:"npx vite --config tests/journey-qa/vite.config.mjs",url:"http://127.0.0.1:4157/tests/journey-qa/",timeout:120000,cwd:process.cwd(),env:{PGPASSWORD:""}},
  reporter:"line"
});
