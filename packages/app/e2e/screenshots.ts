import { type Page, test } from "@playwright/test";

const IS_ENABLED = process.env.E2E_SCREENSHOTS === "1";

/** Saves a picture for a person to look at. It's off by default because each one takes over a second through WSL. */
export async function takeScreenshot(page: Page, name: string, options: { fullPage?: boolean } = {}): Promise<void> {
  if (!IS_ENABLED) return;
  // Menus and drawers may still be fading in.
  await page.waitForTimeout(300);
  await page.screenshot({ ...options, path: test.info().outputPath(`${name}.png`) });
}
