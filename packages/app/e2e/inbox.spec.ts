import { expect, type Locator, type Page } from "@playwright/test";
import { addFeed } from "./add-feed.ts";
import { test } from "./app-test.ts";
import { FIXTURE_ORIGIN } from "./fixture-sites.ts";
import { takeScreenshot } from "./screenshots.ts";
import { waitUntilStill } from "./wait-until-still.ts";

/** Leaves out the two whose content can't be had. */
const ESSAY_COUNT = 6;
const WORD_COUNT = /^(About )?[\d,]+ words$/;

function heading(page: Page) {
  return page.getByRole("heading", { level: 1 });
}

async function press(page: Page, ...keys: string[]): Promise<void> {
  for (const key of keys) await page.keyboard.press(key);
}

function stories(page: Page, priority: "High" | "Mediocre" | "Low") {
  const label = page.getByText(`${priority} priority`, { exact: true });
  return page.getByRole("region", { name: "Reading list" }).getByRole("listitem").filter({ has: label });
}

/** They stay open until the story leaves the page. */
async function showActions(story: Locator): Promise<void> {
  await story.getByRole("button", { name: /^Show actions/ }).click();
  await expect(story.getByRole("button", { name: /^Hide actions/ })).toBeFocused();
}

test("empty the inbox by keyboard, then browse and reprioritize", async ({ page, request }) => {
  await request.get(`${FIXTURE_ORIGIN}/reset`);
  await page.goto("/");
  await addFeed(page, `${FIXTURE_ORIGIN}/essays/feed`);
  await expect(page.getByRole("button", { name: `Prioritize ${ESSAY_COUNT} new posts` })).toBeVisible();
  await expect(page.getByText("Couldn't get 2 new posts.")).toBeVisible();
  await takeScreenshot(page, "inbox");

  await page.reload();
  await expect(page.getByRole("button", { name: `Prioritize ${ESSAY_COUNT} new posts` })).toBeFocused();
  await press(page, "Enter");
  await expect(page.getByText(`1 of ${ESSAY_COUNT}`)).toBeVisible();
  const firstTitle = await heading(page).innerText();

  await test.step("prioritize the first post as high", async () => {
    await expect(page.getByText(WORD_COUNT)).toBeVisible();
    await takeScreenshot(page, "priority");
    await press(page, "ArrowUp");
    await expect(page.getByText(`2 of ${ESSAY_COUNT}`)).toBeVisible();
  });

  let openedTitle = "";
  await test.step("open a post and come back to the same place", async () => {
    openedTitle = await heading(page).innerText();
    await heading(page).getByRole("link").click();
    await page.getByRole("link", { name: "Back to posts" }).click();
    await expect(page.getByText(`2 of ${ESSAY_COUNT}`)).toBeVisible();
  });

  await test.step("prioritize the rest", async () => {
    for (let position = 2; position <= ESSAY_COUNT; position += 1) {
      await expect(page.getByText(`${position} of ${ESSAY_COUNT}`)).toBeVisible();
      await expect(page.getByText(WORD_COUNT)).toBeVisible();
      await press(page, "d");
    }
    await expect(page.getByText("You're all caught up!")).toBeVisible();
  });

  const high = stories(page, "High");
  const mediocre = stories(page, "Mediocre");
  const low = stories(page, "Low");
  const readingList = page.getByRole("region", { name: "Reading list" });
  const firstStory = readingList.getByRole("listitem").filter({ hasText: firstTitle });
  await test.step("find the posts by priority", async () => {
    await expect(high).toHaveCount(1);
    await expect(high.getByRole("link", { name: firstTitle, exact: true })).toBeVisible();
    await expect(high.getByText(WORD_COUNT)).toBeVisible();
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 1);
    await takeScreenshot(page, "clear", { fullPage: true });
  });

  await test.step("lower a priority one step at a time", async () => {
    const lower = { name: `Lower priority: ${firstTitle}`, exact: true };
    await showActions(high);
    await expect(high.getByRole("button", { name: `Raise priority: ${firstTitle}`, exact: true })).toBeDisabled();
    await high.getByRole("button", lower).click();
    await expect(firstStory).toHaveAttribute("data-priority", "mediocre");
    await firstStory.getByRole("button", lower).click();
    await expect(firstStory).toHaveAttribute("data-priority", "low");
    await expect(firstStory.getByRole("button", lower)).toBeDisabled();
    await takeScreenshot(page, "actions", { fullPage: true });
    await firstStory.getByRole("button", { name: /^Hide actions/ }).click();
    await expect(low.getByRole("link", { name: firstTitle, exact: true })).toBeVisible();
  });

  await test.step("see why a post failed, and try again from the list", async () => {
    await page.getByRole("link", { name: "Feeds", exact: true }).click();
    await page.getByRole("link", { name: "Essays", exact: true }).click();
    const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Unreliable", exact: true }) });
    await expect(row).toContainText("Failed");
    await row.getByRole("button", { name: "Why it failed: Unreliable" }).click();
    await expect(page.getByText("connection closed")).toBeVisible();
    await takeScreenshot(page, "failed");
    await page.keyboard.press("Escape");
    await row.getByRole("button", { name: "Try again: Unreliable" }).click();
    await expect(row.getByText(WORD_COUNT)).toBeVisible();
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page.getByText("1 post waiting")).toBeVisible();
    await expect(low.getByRole("link", { name: firstTitle, exact: true })).toBeVisible();
    await takeScreenshot(page, "one-to-prioritize", { fullPage: true });
    await page.getByRole("link", { name: "Feeds", exact: true }).click();
    await page.getByRole("link", { name: "Essays", exact: true }).click();
    await page.getByRole("button", { name: "Done: Unreliable" }).click();
    await page.getByRole("button", { name: "Not done: Unreliable" }).waitFor();
  });

  await test.step("find the opened post in the history", async () => {
    await page.getByRole("link", { name: "History" }).click();
    const latest = page.getByRole("main").getByRole("listitem").first();
    await expect(latest).toContainText("Opened");
    await takeScreenshot(page, "history");
  });

  await test.step("save a post to a new list, then find it there with how much was read", async () => {
    await page.getByRole("main").getByRole("link", { name: openedTitle, exact: true }).click();
    const title = await heading(page).first().innerText();
    await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add to list" }).click();
    await page.getByRole("combobox", { name: "List" }).fill("Yard work");
    await page.getByRole("option", { name: 'Create "Yard work"' }).click();
    await page.getByRole("textbox", { name: "Note" }).fill("For the fall");
    await takeScreenshot(page, "add-to-list");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const places = page.getByRole("list", { name: "Saved in" });
    await expect(places).toContainText("For the fall");
    await expect(page.getByRole("button", { name: "Add to list" })).toBeVisible();
    await waitUntilStill(page);
    await takeScreenshot(page, "display");

    // Leaving this way saves how much was read, whereas loading another address could come before it's saved.
    await page.getByRole("link", { name: "Back to posts" }).click();
    await page.getByRole("link", { name: "Lists", exact: true }).click();
    await expect(page.getByRole("link", { name: "Favorites", exact: true })).toBeVisible();
    await takeScreenshot(page, "lists");
    await page.getByRole("link", { name: "Yard work", exact: true }).click();
    const titleLink = page.getByRole("link", { name: title, exact: true });
    const saved = page.getByRole("main").getByRole("listitem").filter({ has: titleLink });
    await expect(saved).toContainText("100% read");
    await expect(saved).toContainText("For the fall");
    await takeScreenshot(page, "list");
    await titleLink.click();
    await expect(places).toContainText("Yard work");
  });

  await test.step("finish the post, which returns home without it", async () => {
    const title = await heading(page).first().innerText();
    await page.getByRole("button", { name: `Done: ${title}`, exact: true }).click();
    await expect(page.getByText("You're all caught up!")).toBeVisible();
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 2);
    await showActions(mediocre.first());
    await mediocre.first().getByRole("button", { name: /^Done/ }).click();
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 3);
    await takeScreenshot(page, "finished");
  });

  await test.step("bring a finished post back from the history", async () => {
    await page.getByRole("link", { name: "History" }).click();
    await page.getByRole("button", { name: /^Not done/ }).first().click();
    await page.getByRole("link", { name: "Home" }).click();
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 2);
  });

  await test.step("clear one priority from the reading list", async () => {
    await showActions(low);
    await low.getByRole("button", { name: /^Raise priority/ }).hover();
    await expect(page.getByRole("tooltip", { name: "Raise priority" })).toBeVisible();
    await low.getByRole("button", { name: /^Clear priority/ }).click();
    await expect(page.getByText("1 post waiting")).toBeVisible();
    await takeScreenshot(page, "reading-list", { fullPage: true });
  });

  await test.step("select the rest in storage and clear their priority", async () => {
    await page.getByRole("link", { name: "Storage" }).click();
    const listed = page.getByRole("list", { name: "Prioritized posts" }).getByRole("listitem");
    await expect(listed).toHaveCount(ESSAY_COUNT - 1);
    await listed.first().click();
    await expect(page.getByText("1 selected")).toBeVisible();
    await page.getByRole("button", { name: "Prioritized: Last 7 days" }).click();
    await expect(page.getByRole("button", { name: "Last 30 days" })).toBeVisible();
    await takeScreenshot(page, "storage", { fullPage: true });
    await page.getByRole("button", { name: "Last 30 days" }).click();
    await expect(page.getByRole("button", { name: "Prioritized: Last 30 days" })).toBeVisible();
    await expect(page.getByText("1 selected")).toBeHidden();
    await page.getByRole("checkbox", { name: "Select all" }).click();
    await page.getByRole("button", { name: `Clear priority of ${ESSAY_COUNT - 1} posts` }).click();
    await expect(page.getByText("You didn't prioritize any posts on these dates.")).toBeVisible();
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page.getByText(`${ESSAY_COUNT - 1} posts waiting`)).toBeVisible();
  });

  await test.step("be asked prominently again after clearing when posts were last prioritized", async () => {
    await page.getByRole("link", { name: "Storage" }).click();
    const lastPrioritized = page.getByRole("region", { name: "Last prioritized" });
    await expect(lastPrioritized).toContainText("Today at");
    await takeScreenshot(page, "last-prioritized", { fullPage: true });
    await page.getByRole("button", { name: "Clear last prioritized" }).click();
    await expect(lastPrioritized).toContainText("Never");
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page.getByRole("button", { name: `Prioritize ${ESSAY_COUNT - 1} new posts` })).toBeVisible();
  });

  await test.step("prioritize older posts from the end of the page", async () => {
    await page.getByRole("button", { name: `Prioritize ${ESSAY_COUNT - 1} new posts` }).click();
    for (let position = 1; position < ESSAY_COUNT; position += 1) {
      await expect(page.getByText(`${position} of ${ESSAY_COUNT - 1}`)).toBeVisible();
      await press(page, "a");
    }
    await expect(page.getByText("You're all caught up!")).toBeVisible();

    const older = page.getByRole("button", { name: /^Prioritize \d+ older posts?$/ });
    const label = await older.innerText();
    const olderCount = Number(label.match(/\d+/)![0]);
    await takeScreenshot(page, "older", { fullPage: true });
    await older.click();
    await expect(page.getByText(`1 of ${olderCount}`)).toBeVisible();
    const olderTitle = await heading(page).innerText();
    for (let position = 1; position <= olderCount; position += 1) {
      await expect(page.getByText(`${position} of ${olderCount}`)).toBeVisible();
      await press(page, "w");
    }
    await expect(page.getByText("You're all caught up!")).toBeVisible();
    await expect(older).toBeHidden();
    await expect(high.getByRole("link", { name: olderTitle, exact: true })).toBeVisible();
    await takeScreenshot(page, "caught-up", { fullPage: true });
  });

  await test.step("come back from a post to the same place on the front page", async () => {
    const lastLink = readingList.getByRole("heading").last().getByRole("link");
    await lastLink.scrollIntoViewIfNeeded();
    await waitUntilStill(page);
    const scrollY = await page.evaluate(() => window.scrollY);
    expect(scrollY).toBeGreaterThan(0);

    async function expectSamePlace(): Promise<void> {
      await expect(lastLink).toBeVisible();
      await waitUntilStill(page);
      const distance = Math.abs((await page.evaluate(() => window.scrollY)) - scrollY);
      expect(distance).toBeLessThanOrEqual(1);
    }

    await lastLink.click();
    await page.getByRole("link", { name: "Back to posts" }).click();
    await expectSamePlace();

    await page.getByRole("link", { name: "Feeds", exact: true }).click();
    await page.getByRole("link", { name: "Home" }).click();
    await expectSamePlace();
  });
});
