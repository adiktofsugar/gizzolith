import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          // A simulated browser turns the reader engine's .wasm path into a web address that nothing serves.
          include: ["dev-server/**/*.test.ts", "src/display/__test__/PdfReaderStore.test.ts"],
        },
      },
      {
        test: {
          name: "ui",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/display/__test__/PdfReaderStore.test.ts"],
          environment: "jsdom",
          setupFiles: ["test-support/component-setup.ts"],
        },
      },
    ],
  },
});
