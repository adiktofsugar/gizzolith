import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { devBackendPlugin } from "./dev-server/dev-backend-plugin.ts";

export default defineConfig({
  plugins: [react(), devBackendPlugin()],
  cacheDir: process.env.FEED_READER_VITE_CACHE_DIR,
  // Pre-bundling moves MuPDF's script away from the .wasm file it loads by relative path.
  optimizeDeps: { exclude: ["mupdf"] },
  // MuPDF loads its .wasm with a top-level await.
  build: { target: "es2022" },
  server: {
    // Development happens from other devices, reached by whatever name or address they use for this machine.
    host: true,
    allowedHosts: true,
    port: 5180,
    strictPort: true,
  },
});
