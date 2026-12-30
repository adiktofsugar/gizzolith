import { chromium, expect, type Page, type Request, test as playwrightTest } from "@playwright/test";
import { ANDROID_APP_ID, findEmulator, showAndroidApp } from "./android-app.ts";
import { WINDOWS_DEBUGGING_PORT } from "./windows-app.ts";
import { openWindowsTunnel } from "./windows-tunnel.ts";

const APP_ORIGIN = "http://tauri.localhost";

export type AppPlatform = "windows" | "android";

interface AppFixtures {
  /** Does something that opens a web address in the default browser, and comes back. */
  expectToOpenLink: (address: string, action: () => Promise<void>) => Promise<void>;
  /** Does something that opens a saved image in the default image viewer, and comes back. */
  expectToOpenImage: (action: () => Promise<void>) => Promise<void>;
}

interface WorkerFixtures {
  appPlatform: AppPlatform;
  appPage: Page;
}

async function connectToWindows(): Promise<Page> {
  await openWindowsTunnel(WINDOWS_DEBUGGING_PORT);
  const debuggingOrigin = `http://127.0.0.1:${WINDOWS_DEBUGGING_PORT}`;
  const listPages = async () => {
    const response = await fetch(`${debuggingOrigin}/json/list`, { signal: AbortSignal.timeout(5_000) });
    return response.text();
  };
  // Playwright can hang if it connects while the app is still starting.
  await expect(async () => expect(await listPages()).toContain(APP_ORIGIN)).toPass({ timeout: 30_000 });
  const webview = await chromium.connectOverCDP(debuggingOrigin);
  return webview.contexts()[0]!.pages()[0]!;
}

async function connectToAndroid(): Promise<Page> {
  const emulator = await findEmulator();
  await showAndroidApp(emulator);
  const webview = await emulator.webView({ pkg: ANDROID_APP_ID });
  return webview.page();
}

/** Waits for another app to cover this one, then comes back, since Android pauses pages that are out of sight. */
async function leaveAndroidApp(action: () => Promise<void>): Promise<void> {
  await action();
  const emulator = await findEmulator();
  const activityInFront = async () => {
    const activities = await emulator.shell("dumpsys activity activities | grep topResumedActivity");
    return activities.toString();
  };
  await expect.poll(activityInFront).not.toContain(ANDROID_APP_ID);
  await showAndroidApp(emulator);
  await expect.poll(activityInFront).toContain(ANDROID_APP_ID);
}

/** Finds the call to Rust that something leads to. On Android, calls aren't requests, so they can't be seen. */
async function catchCall(page: Page, command: string, action: () => Promise<void>): Promise<Request> {
  const calling = page.waitForRequest((request) => decodeURIComponent(request.url()).endsWith(`/${command}`));
  await action();
  return calling;
}

/** A page from outside Playwright's own browser ignores its base URL. */
function resolveAddresses(page: Page): void {
  const goto = page.goto.bind(page);
  page.goto = (url, options) => goto(new URL(url, APP_ORIGIN).href, options);
}

export const test = playwrightTest.extend<AppFixtures, WorkerFixtures>({
  appPlatform: ["windows", { option: true, scope: "worker" }],

  appPage: [
    async ({ appPlatform }, use) => {
      const page = await (appPlatform === "windows" ? connectToWindows() : connectToAndroid());
      resolveAddresses(page);
      await use(page);
    },
    { scope: "worker" },
  ],

  page: async ({ appPage }, use) => use(appPage),

  expectToOpenLink: async ({ appPlatform, page }, use) => {
    await use(async (address, action) => {
      if (appPlatform === "android") return leaveAndroidApp(action);
      const call = await catchCall(page, "plugin:opener|open_url", action);
      expect(call.postDataJSON()).toMatchObject({ url: address });
    });
  },

  expectToOpenImage: async ({ appPlatform, page }, use) => {
    await use(async (action) => {
      if (appPlatform === "android") return leaveAndroidApp(action);
      const call = await catchCall(page, "open_image", action);
      const answer = await call.response();
      expect(answer?.headers()["tauri-response"]).toBe("ok");
    });
  },
});
