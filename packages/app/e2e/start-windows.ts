import { expect, test } from "@playwright/test";
import { startWindowsApp } from "./windows-app.ts";
import { APP_ORIGIN, connectToDebugger } from "./windows-debugger.ts";

test("start the app on Windows", async () => {
  startWindowsApp();
  const { listPages } = await connectToDebugger();
  // Playwright can hang if it connects while the app is still starting. Waiting here also means that the other tests
  // are skipped if it never does.
  await expect(async () => expect(await listPages()).toContain(APP_ORIGIN)).toPass({ timeout: 30_000 });
});
