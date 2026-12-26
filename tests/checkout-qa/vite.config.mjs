import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Keep the quote client, order mapper, checkout gates and both order screens intact.
// Replace outside connections (including database, notifications and auth) locally.
const external = [
  "../../components/layout/MainLayout", "../../components/seo/SEO", "../../constants/contact",
  "../../contexts/AuthContext", "../../services/notificationService", "../../utils/decotileUtils",
  "./orderAccess.js", "../lib/auth.js", "../lib/analytics.js", "../lib/supabaseClient.js",
  "../../lib/supabaseClient.js", "../utils/brandUtils.js", "../utils/shippingUtils.js"
];
const replacement = fileURLToPath(new URL("./mockApi.js",import.meta.url));
export default defineConfig({
  optimizeDeps: {entries: ['tests/checkout-qa/index.html']},
  plugins:[react()],
  resolve:{ alias: external.map(find => ({find,replacement})) },
  server:{ host:"127.0.0.1",port:4155,strictPort:true }
});
