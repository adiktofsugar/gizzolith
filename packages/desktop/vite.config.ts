import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { DevBackendPlugin } from "./dev-server/DevBackendPlugin.ts";

export default defineConfig({
  plugins: [react(), new DevBackendPlugin()],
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
