import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { FIXTURE_ORIGIN } from "./e2e/fixture-sites.ts";

const DESKTOP_PORT = 5196;
const TABLET_PORT = 5197;

function appServer(port: number) {
  // A throwaway folder per project, so tests never touch the real library or each other's.
  const dataFolder = mkdtempSync(join(tmpdir(), "feed-reader-e2e-"));
  return {
    // The lock guards Vite's shared cache folder, which these servers don't share.
    command: `pnpm exec vite --port ${port} --bypass-lock`,
    url: `http://localhost:${port}`,
    env: { FEED_READER_DATA_DIR: dataFolder, FEED_READER_VITE_CACHE_DIR: join(dataFolder, "vite") },
  };
}

export default defineConfig({
  testDir: "e2e",
  // The fixture feeds change between requests, so runs must not overlap. Files run in alphabetical order, and
  // feeds.spec.ts has to be first because it starts from an empty library. inbox.spec.ts has to be before
  // post-display.spec.ts, which adds the same feed if it's missing.
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${DESKTOP_PORT}` } },
    { name: "tablet", use: { ...devices["Galaxy Tab S4"], baseURL: `http://localhost:${TABLET_PORT}` } },
  ],
  webServer: [
    { command: "node e2e/fixture-sites.ts", url: `${FIXTURE_ORIGIN}/kitchen/feed` },
    appServer(DESKTOP_PORT),
    appServer(TABLET_PORT),
  ],
});
