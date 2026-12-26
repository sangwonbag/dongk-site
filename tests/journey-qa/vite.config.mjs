import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const replacement=fileURLToPath(new URL("./mockApi.jsx",import.meta.url));
const aliases=[
  "../../components/layout/MainLayout","../../components/seo/SEO","../../constants/contact",
  "../../contexts/AuthContext","../../contexts/EstimateCartContext","../../contexts/InquiryAccessContext",
  "./MaterialSearchModal","../MyPage/GuestQuoteLink","../../services/notificationService",
  "../../utils/loadDaumPostcode","../../utils/brandUtils","../../utils/materialImageResolver",
  "../../utils/productImageResolver","../../config/categoryConfig","../../utils/supabaseFetcher",
  "../../utils/decotileUtils","./orderAccess.js","../lib/auth.js","../lib/analytics.js",
  "../lib/supabaseClient.js","../../lib/supabaseClient.js","../utils/brandUtils.js",
  "../utils/shippingUtils.js","@supabase/supabase-js"
];
export default defineConfig({
  optimizeDeps:{entries:["tests/journey-qa/index.html"]},
  plugins:[react()],
  resolve:{alias:aliases.map(find=>({find,replacement}))},
  server:{host:"127.0.0.1",port:4157,strictPort:true}
});
