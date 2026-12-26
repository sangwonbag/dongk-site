import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const mocks = [
  "../../components/layout/MainLayout", "../../components/seo/SEO", "../../constants/contact",
  "../../contexts/AuthContext", "../../services/estimateInquiryService", "../../services/confirmedQuote",
  "./CustomerEstimateView", "./GuestQuoteLink"
];
const replacement = fileURLToPath(new URL("./mockFlow.js", import.meta.url));
export default defineConfig({
  optimizeDeps: {entries: ['tests/customer-qa/index.html']},
  plugins:[react()],
  resolve:{ alias:mocks.map(find=>({ find, replacement })) },
  server:{ host:"127.0.0.1", port:4152, strictPort:true }
});
