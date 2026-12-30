import { expect, type Page } from "@playwright/test";
import { test } from "./app-test.ts";
import { FIXTURE_ORIGIN } from "./fixture-sites.ts";

async function addFeed(page: Page, address: string): Promise<void> {
  await page.getByRole("button", { name: "Add feed" }).click();
  await page.getByLabel("Feed or website address").fill(address);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

function postTitles(page: Page) {
  return page.getByRole("main").getByRole("listitem").locator("a").filter({ hasText: /roses|Compost|mulch|bread/ });
}

test("add feeds, refresh, filter, open, and manage a feed", async ({ page, expectToOpenLink, request }) => {
  await request.get(`${FIXTURE_ORIGIN}/reset`);
  await page.goto("/posts");
  await expect(page.getByText("Add a feed to get started.")).toBeVisible();

  await test.step("report an address with no feed", async () => {
    await page.getByRole("button", { name: "Add feed" }).click();
    await page.getByLabel("Feed or website address").fill(`${FIXTURE_ORIGIN}/missing`);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("The site answered with HTTP 404")).toBeVisible();
    await page.keyboard.press("Escape");
  });

  await test.step("add one feed by its website and one directly", async () => {
    await addFeed(page, `${FIXTURE_ORIGIN}/garden`);
    await addFeed(page, `${FIXTURE_ORIGIN}/kitchen/feed`);
    await expect(postTitles(page)).toHaveText(["Compost basics", "Slow bread", "Pruning roses"]);
  });

  await test.step("refresh picks up a new post", async () => {
    await page.getByRole("button", { name: "Refresh all" }).click();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Slow bread", "Pruning roses"]);
  });

  await test.step("filter by text, then by feed", async () => {
    await page.getByLabel("Filter posts").fill("kitchen bread");
    await expect(postTitles(page)).toHaveText(["Slow bread"]);
    await page.getByLabel("Filter posts").fill("");
    await page.getByRole("combobox", { name: "Feed" }).click();
    await page.getByRole("option", { name: "Garden Notes" }).click();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
  });

  await test.step("everything survives a reload", async () => {
    await page.reload();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
  });

  await test.step("open a post, then its original, then return to the same filtered list", async () => {
    await page.getByRole("link", { name: "Compost basics" }).click();
    await expect(page.getByRole("heading", { name: "Compost basics" })).toBeVisible();
    const original = `${FIXTURE_ORIGIN}/posts/Compost%20basics`;
    await expectToOpenLink(original, () => page.getByRole("link", { name: "View on site" }).click());
    await page.getByRole("link", { name: "Back to posts" }).click();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
  });

  await test.step("rename a feed from its page", async () => {
    await page.getByRole("main").getByRole("link", { name: "Garden Notes" }).first().click();
    await expect(postTitles(page)).toHaveText(["Winter mulch", "Compost basics", "Pruning roses"]);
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
    await page.getByRole("link", { name: "Posts" }).click();
    await expect(postTitles(page)).toHaveCount(4);
    await page.screenshot({ path: test.info().outputPath("posts.png") });
  });

  await test.step("see how much space saved content takes", async () => {
    await page.getByRole("link", { name: "Storage" }).click();
    await expect(page.getByRole("region", { name: "Feed content" })).toContainText(/[1-9]\d* files?/);
    await page.screenshot({ path: test.info().outputPath("storage.png") });
  });

  await test.step("empty the cache, then read a post that has to be downloaded again", async () => {
    await page.getByRole("button", { name: "Empty cache" }).click();
    await page.getByRole("button", { name: "Delete files" }).click();
    await expect(page.getByRole("region", { name: "Articles" })).toContainText("0 files");
    await expect(page.getByRole("region", { name: "Feed content" })).toContainText(/[1-9]\d* files?/);
    await page.getByRole("link", { name: "Posts" }).click();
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
    await page.getByRole("button", { name: "Refresh all" }).click();
    await expect(feedContent).toContainText(/\([1-9]\d* files?\)/);
  });
});
