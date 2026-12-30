import { defineConfig } from "@playwright/test";
import type { AppPlatform } from "./e2e/app-test.ts";
import { FIXTURE_ORIGIN } from "./e2e/fixture-sites.ts";

export default defineConfig<object, { appPlatform: AppPlatform }>({
  testDir: "e2e",
  // One app has one library, and the fixture feeds change between requests. Files run in alphabetical order, and
  // feeds.spec.ts has to be first because it starts from an empty library. inbox.spec.ts has to be before
  // post-display.spec.ts, which adds the same feed if it's missing.
  workers: 1,
  // An emulator is much slower than a real device.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  projects: [
    { name: "start-windows", testMatch: "start-windows.ts", teardown: "stop-windows" },
    { name: "stop-windows", testMatch: "stop-windows.ts" },
    { name: "windows", use: { appPlatform: "windows" }, dependencies: ["start-windows"] },
    { name: "start-android", testMatch: "start-android.ts" },
    { name: "android", use: { appPlatform: "android" }, dependencies: ["start-android"] },
  ],
  webServer: { command: "node e2e/fixture-sites.ts", url: `${FIXTURE_ORIGIN}/kitchen/feed` },
});
