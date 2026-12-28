import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "dev-server", include: ["dev-server/**/*.test.ts"] } },
      {
        test: {
          name: "ui",
          include: ["src/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: ["test-support/component-setup.ts"],
        },
      },
    ],
  },
});
