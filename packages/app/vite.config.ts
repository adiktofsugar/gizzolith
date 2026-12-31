import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Tauri sets it when the page is for another device, which can't reach this one as `localhost`. */
const deviceHost = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react()],
  // Rust's errors are printed to the same terminal.
  clearScreen: false,
  // Pre-bundling moves MuPDF's script away from the .wasm file it loads by relative path.
  optimizeDeps: { exclude: ["mupdf"] },
  // MuPDF loads its .wasm with a top-level await.
  build: { target: "es2022" },
  server: {
    host: deviceHost ?? false,
    // Tauri expects it here. See `devUrl` in `tauri.conf.json`.
    port: 5180,
    strictPort: true,
    // Tauri watches its own code, and test reports have nothing to do with the page.
    watch: { ignored: ["**/src-tauri/**", "**/playwright-report/**", "**/test-results/**"] },
  },
});
