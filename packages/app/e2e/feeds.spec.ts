import { expect, type Page } from "@playwright/test";
import { addFeed } from "./add-feed.ts";
import { test } from "./app-test.ts";
import { FIXTURE_ORIGIN } from "./fixture-sites.ts";
import { takeScreenshot } from "./screenshots.ts";

function postTitles(page: Page) {
  return page.getByRole("main").getByRole("listitem").locator("a").filter({ hasText: /roses|Compost|mulch|bread/ });
}

async function openFeed(page: Page, name: string): Promise<void> {
  await page.getByRole("link", { name: "Feeds", exact: true }).click();
  await page.getByRole("main").getByRole("link", { name, exact: true }).click();
}

test("add feeds, refresh, open, and manage a feed", async ({ page, expectToOpenLink, request }) => {
  await request.get(`${FIXTURE_ORIGIN}/reset`);
  await page.goto("/feeds");
  await expect(page.getByText("Add a feed to get started.")).toBeVisible();

  await test.step("report an address with no feed", async () => {
    await page.getByRole("button", { name: "Add feed" }).click();
    await page.getByLabel("Name, topic or address").fill(`${FIXTURE_ORIGIN}/missing`);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("The site answered with HTTP 404")).toBeVisible();
    await page.keyboard.press("Escape");
  });

  await test.step("add one feed by its website and one directly", async () => {
    await addFeed(page, `${FIXTURE_ORIGIN}/garden`);
    await addFeed(page, `${FIXTURE_ORIGIN}/kitchen/feed`);
    await openFeed(page, "Kitchen Log");
    await expect(postTitles(page)).toHaveText(["Slow bread"]);
    await openFeed(page, "Garden Notes");
    await expect(postTitles(page)).toHaveText(["Compost basics", "Pruning roses"]);
  });

  await test.step("refresh picks up a new post", async () => {
    await page.getByRole("button", { name: "Check for new posts" }).click();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
  });

  await test.step("everything survives a reload", async () => {
    await page.reload();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
  });

  await test.step("open a post, then its original, then return to the same list", async () => {
    await page.getByRole("link", { name: "Compost basics" }).click();
    await expect(page.getByRole("heading", { name: "Compost basics" })).toBeVisible();
    const original = `${FIXTURE_ORIGIN}/posts/Compost%20basics`;
    await expectToOpenLink(original, () => page.getByRole("link", { name: "View on site" }).click());
    await page.getByRole("link", { name: "Back to posts" }).click();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
  });

  await test.step("search for a post, then from there for another feed, and come back", async () => {
    const searchField = page.getByLabel("Search feeds and post titles");
    const results = page.getByRole("dialog").getByRole("button");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await searchField.fill("notes");
    await expect(results.first()).toHaveText(/Garden Notes.*Feed/);
    await searchField.fill("compots");
    await expect(results.first()).toHaveText(/Compost basics.*Garden Notes.*Post/);
    await takeScreenshot(page, "search");
    await searchField.press("Enter");
    await expect(page.getByRole("heading", { name: "Compost basics" })).toBeVisible();

    await page.getByRole("button", { name: "Search", exact: true }).click();
    await searchField.fill("kitchen");
    await expect(results.first()).toHaveText(/Kitchen Log.*Feed/);
    await results.first().click();
    await expect(page.getByRole("heading", { name: "Kitchen Log" })).toBeVisible();
    await expect(postTitles(page)).toHaveText(["Slow bread"]);

    await page.keyboard.press("ControlOrMeta+K");
    await searchField.fill("garden notes");
    await expect(results.first()).toHaveText(/Garden Notes.*Feed/);
    await searchField.press("Enter");
    await expect(page.getByRole("heading", { name: "Garden Notes" })).toBeVisible();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
  });

  await test.step("rename a feed from its page", async () => {
    await page.getByRole("button", { name: "Rename feed" }).click();
    await page.getByLabel("Feed name").fill("My Garden");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "My Garden" })).toBeVisible();
  });

  await test.step("remove the feed, then undo", async () => {
    await page.getByRole("button", { name: "Remove feed" }).click();
    const removedFeeds = page.getByRole("region", { name: "Removed feeds" });
    await expect(removedFeeds.getByText("My Garden")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(removedFeeds).toBeHidden();
    await takeScreenshot(page, "feeds");
    await openFeed(page, "My Garden");
    await expect(postTitles(page)).toHaveCount(3);
    await takeScreenshot(page, "feed");
  });

  await test.step("see how much space saved content takes", async () => {
    await page.getByRole("link", { name: "Storage" }).click();
    await expect(page.getByRole("region", { name: "Feed content" })).toContainText(/[1-9]\d* files?/);
    await takeScreenshot(page, "storage");
  });

  await test.step("empty the cache, then read a post that has to be downloaded again", async () => {
    await page.getByRole("button", { name: "Empty cache" }).click();
    await page.getByRole("button", { name: "Delete files" }).click();
    await expect(page.getByRole("region", { name: "Articles" })).toContainText("0 files");
    await expect(page.getByRole("region", { name: "Feed content" })).toContainText(/[1-9]\d* files?/);
    await openFeed(page, "My Garden");
    await page.getByRole("link", { name: "Compost basics" }).click();
    await expect(page.getByRole("heading", { name: "Compost basics" })).toBeVisible();
    await page.getByRole("link", { name: "Back to posts" }).click();
  });

  await test.step("delete feed content, then refresh to get back what feeds still have", async () => {
    await page.getByRole("link", { name: "Storage" }).click();
    await page.getByRole("button", { name: "Delete feed content" }).click();
    await page.getByRole("button", { name: "Delete permanently" }).click();
    const feedContent = page.getByRole("region", { name: "Feed content" });
    await expect(feedContent).toContainText("(0 files)");
    await page.getByRole("button", { name: "Check for new posts" }).click();
    await expect(feedContent).toContainText(/\([1-9]\d* files?\)/);
  });
});
