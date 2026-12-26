import {defineConfig} from "@playwright/test";
export default defineConfig({
  testDir:".",testMatch:"guest.spec.mjs",timeout:25000,
  use:{baseURL:"http://127.0.0.1:4156",browserName:"chromium",headless:true},
  webServer:{command:"npx vite --config tests/guest-qa/vite.config.mjs",url:"http://127.0.0.1:4156/tests/guest-qa/",timeout:90000,cwd:process.cwd()},
  reporter:"line"
});
