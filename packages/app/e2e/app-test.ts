import { chromium, expect, type Page, type Request, type Route, test as playwrightTest } from "@playwright/test";
import { ANDROID_APP_ID, findEmulator, showAndroidApp } from "./android-app.ts";
import { APP_ORIGIN, connectToDebugger } from "./windows-debugger.ts";

export type AppPlatform = "windows" | "android";

interface AppFixtures {
  /** Does something that opens a web address in the default browser. Only Android really opens it, and comes back. */
  expectToOpenLink: (address: string, action: () => Promise<void>) => Promise<void>;
  /** Does something that opens a saved GIF in the default image viewer. Only Android really opens it, and comes back. */
  expectToOpenImage: (action: () => Promise<void>) => Promise<void>;
}

interface WorkerFixtures {
  appPlatform: AppPlatform;
  appPage: Page;
}

async function connectToWindows(): Promise<Page> {
  const { debuggingOrigin, listPages } = await connectToDebugger();
  // Without this, every test would wait for its own timeout after the app has crashed.
  expect(await listPages()).toContain(APP_ORIGIN);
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

/**
 * Answers the call to Rust that something leads to, so that nothing opens on this computer. On Android, calls aren't
 * requests, so they can't be seen.
 */
async function interceptCall(page: Page, command: string, action: () => Promise<void>): Promise<Request> {
  const isCall = (url: URL) => decodeURIComponent(url.pathname) === `/${command}`;
  const answer = (route: Route) =>
    route.fulfill({
      json: null,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-expose-headers": "Tauri-Response",
        "tauri-response": "ok",
      },
    });
  await page.route(isCall, answer);
  try {
    const answering = page.waitForResponse((response) => isCall(new URL(response.url())));
    await action();
    const response = await answering;
    return response.request();
  } finally {
    await page.unroute(isCall, answer);
  }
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
      const call = await interceptCall(page, "plugin:opener|open_url", action);
      expect(call.postDataJSON()).toMatchObject({ url: address });
    });
  },

  expectToOpenImage: async ({ appPlatform, page }, use) => {
    await use(async (action) => {
      if (appPlatform === "android") return leaveAndroidApp(action);
      const call = await interceptCall(page, "open_image", action);
      expect(call.postDataJSON()).toMatchObject({ mediaType: "image/gif", contents: expect.stringMatching(/^R0lGOD/) });
    });
  },
});
