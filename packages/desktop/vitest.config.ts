import { defineConfig } from "vitest/config";

const MUPDF_TESTS = ["src/display/__test__/PdfReaderStore.test.ts", "src/content/__test__/pdf-text.test.ts"];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          // A simulated browser turns the reader engine's .wasm path into a web address that nothing serves.
          include: ["dev-server/**/*.test.ts", ...MUPDF_TESTS],
        },
      },
      {
        test: {
          name: "ui",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: MUPDF_TESTS,
          environment: "jsdom",
          setupFiles: ["test-support/component-setup.ts"],
        },
      },
    ],
  },
});
