import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import {fileURLToPath} from "node:url";

const fake = fileURLToPath(new URL("./mock.js", import.meta.url));
const imported = ["../../contexts/AuthContext","../lib/supabaseClient.js","../lib/auth.js","../lib/analytics.js","./orderAccess.js"];
export default defineConfig({
  plugins:[react()],
  optimizeDeps:{entries:["tests/guest-qa/index.html"]},
  resolve:{alias:imported.map(find=>({find,replacement:fake}))},
  server:{host:"127.0.0.1",port:4156,strictPort:true}
});
