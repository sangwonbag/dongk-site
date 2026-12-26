import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {fileURLToPath} from "node:url";
const local = file=>fileURLToPath(new URL(file,import.meta.url));
const aliases = [
  "../../components/layout/MainLayout", "../../constants/contact", "../../contexts/EstimateCartContext",
  "../../contexts/AuthContext", "./MaterialSearchModal", "../../services/estimateInquiryService",
  "../../utils/loadDaumPostcode", "../../utils/brandUtils", "../../utils/materialImageResolver",
  "../../utils/productImageResolver", "../../components/seo/SEO", "../../config/categoryConfig",
  "../../utils/supabaseFetcher"
].map(find => ({find,replacement:local("./mockApi.jsx")}));
aliases.push({ find:"../MyPage/GuestQuoteLink", replacement:local("./mockGuest.jsx") });
export default defineConfig({
  optimizeDeps: {entries: ['tests/form-qa/index.html']},
  plugins:[react()],
  resolve:{alias:aliases},
  server:{host:"127.0.0.1",port:4154,strictPort:true}
});
