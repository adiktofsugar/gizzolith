import { expect } from "@playwright/test";
import { closeAddedFeed } from "./add-feed.ts";
import { shareWithAndroidApp } from "./android-app.ts";
import { test } from "./app-test.ts";
import { FIXTURE_ORIGIN } from "./fixture-sites.ts";

test("add a feed by sharing a page from another app", async ({ appPlatform, page, request }) => {
  test.skip(appPlatform !== "android", "Only Android can share with the app");
  await request.get(`${FIXTURE_ORIGIN}/reset`);
  await page.goto("/feeds");
  await expect(page.getByRole("button", { name: "Add feed" })).toBeVisible();

  await shareWithAndroidApp(`Orchard Diary ${FIXTURE_ORIGIN}/orchard`);
  await expect(page.getByRole("dialog").getByText("Added Orchard Diary")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("shared.png") });
  await closeAddedFeed(page);
  await expect(page.getByRole("main").getByRole("link", { name: "Orchard Diary" })).toBeVisible();
});

test("mention sharing only where it works", async ({ appPlatform, page }) => {
  await page.goto("/feeds");
  await page.getByRole("button", { name: "Add feed" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Feed or website address")).toBeVisible();
  await expect(dialog.getByText("sharing a link")).toBeVisible({ visible: appPlatform === "android" });
  await page.screenshot({ path: test.info().outputPath("dialog.png") });
  await dialog.getByRole("button", { name: "Close" }).click();
});
