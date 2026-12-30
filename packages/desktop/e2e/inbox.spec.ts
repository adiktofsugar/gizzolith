import { expect, type Page } from "@playwright/test";
import { test } from "./app-test.ts";
import { FIXTURE_ORIGIN } from "./fixture-sites.ts";

/** Leaves out the two whose content can't be had. */
const ESSAY_COUNT = 6;
const WORD_COUNT = /^(About )?[\d,]+ words$/;

function heading(page: Page) {
  return page.getByRole("heading", { level: 1 });
}

async function press(page: Page, ...keys: string[]): Promise<void> {
  for (const key of keys) await page.keyboard.press(key);
}

test("empty the inbox by keyboard, then browse and reprioritize", async ({ page, request }) => {
  await request.get(`${FIXTURE_ORIGIN}/reset`);
  await page.goto("/");
  await page.getByRole("button", { name: "Add feed" }).click();
  await page.getByLabel("Feed or website address").fill(`${FIXTURE_ORIGIN}/essays/feed`);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("heading", { name: `Prioritize ${ESSAY_COUNT} posts` })).toBeVisible();
  await expect(page.getByText("Couldn't get 2 posts from these dates.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("inbox.png") });

  await page.reload();
  await expect(page.getByRole("button", { name: "Start" })).toBeFocused();
  await press(page, "Enter");
  await expect(page.getByText(`1 of ${ESSAY_COUNT}`)).toBeVisible();
  const firstTitle = await heading(page).innerText();

  await test.step("prioritize the first post as high", async () => {
    await expect(page.getByText(WORD_COUNT)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("priority.png") });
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

  const high = page.getByRole("region", { name: "High" });
  const low = page.getByRole("region", { name: "Low" });
  await test.step("find the posts by priority", async () => {
    await expect(high.getByRole("listitem")).toHaveCount(1);
    await expect(high.getByRole("link", { name: firstTitle, exact: true })).toBeVisible();
    await expect(high.getByText(WORD_COUNT)).toBeVisible();
    await expect(page.getByRole("region", { name: "Mediocre" }).getByRole("listitem")).toHaveCount(ESSAY_COUNT - 1);
    await page.screenshot({ path: test.info().outputPath("clear.png"), fullPage: true });
  });

  await test.step("lower a priority one step at a time", async () => {
    const lower = { name: `Lower priority: ${firstTitle}`, exact: true };
    await expect(high.getByRole("button", { name: `Raise priority: ${firstTitle}`, exact: true })).toBeDisabled();
    await high.getByRole("button", lower).click();
    await page.getByRole("region", { name: "Mediocre" }).getByRole("button", lower).click();
    await expect(low.getByRole("link", { name: firstTitle, exact: true })).toBeVisible();
    await expect(low.getByRole("button", lower)).toBeDisabled();
  });

  await test.step("see why a post failed, and try again from the list", async () => {
    await page.getByRole("link", { name: "Posts", exact: true }).click();
    const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Unreliable", exact: true }) });
    await expect(row).toContainText("Failed");
    await row.getByRole("button", { name: "Why it failed: Unreliable" }).click();
    await expect(page.getByText("connection closed")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("failed.png") });
    await page.keyboard.press("Escape");
    await row.getByRole("button", { name: "Try again: Unreliable" }).click();
    await expect(row.getByText(WORD_COUNT)).toBeVisible();
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page.getByText("1 post to prioritize")).toBeVisible();
    await expect(low.getByRole("link", { name: firstTitle, exact: true })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("one-to-prioritize.png"), fullPage: true });
    await page.getByRole("link", { name: "Posts", exact: true }).click();
    await page.getByRole("button", { name: "Done: Unreliable" }).click();
    await page.getByRole("button", { name: "Not done: Unreliable" }).waitFor();
  });

  await test.step("find the opened post in the history", async () => {
    await page.getByRole("link", { name: "History" }).click();
    const latest = page.getByRole("main").getByRole("listitem").first();
    await expect(latest).toContainText("Opened");
    await page.screenshot({ path: test.info().outputPath("history.png") });
  });

  await test.step("tag a post while reading, then find it by tag with how much was read", async () => {
    await page.getByRole("main").getByRole("link", { name: openedTitle, exact: true }).click();
    const title = await heading(page).first().innerText();
    await page.getByRole("combobox", { name: "Tags" }).fill("Yard Work");
    await press(page, "Enter");
    await expect(page.getByText("yard work", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: test.info().outputPath("display.png") });

    await page.goto("/tags");
    await page.getByRole("link", { name: "yard work" }).click();
    const tagged = page.getByRole("main").getByRole("listitem");
    await expect(tagged).toHaveCount(1);
    await expect(tagged).toContainText("100% read");
    await page.screenshot({ path: test.info().outputPath("tag.png") });
    await tagged.getByRole("link", { name: title }).click();
    await expect(page.getByText("yard work", { exact: true })).toBeVisible();
  });

  await test.step("finish the post, which returns home without it", async () => {
    const title = await heading(page).first().innerText();
    await page.getByRole("button", { name: `Done: ${title}`, exact: true }).click();
    await expect(page.getByText("You're all caught up!")).toBeVisible();
    const mediocre = page.getByRole("region", { name: "Mediocre" }).getByRole("listitem");
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 2);
    await mediocre.first().getByRole("button", { name: /^Done/ }).click();
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 3);
    await page.screenshot({ path: test.info().outputPath("finished.png") });
  });

  await test.step("bring a finished post back from the history", async () => {
    await page.getByRole("link", { name: "History" }).click();
    await page.getByRole("button", { name: /^Not done/ }).first().click();
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page.getByRole("region", { name: "Mediocre" }).getByRole("listitem")).toHaveCount(ESSAY_COUNT - 2);
  });

  await test.step("clear one priority from the reading list", async () => {
    await low.getByRole("button", { name: /^Raise priority/ }).hover();
    await expect(page.getByRole("tooltip", { name: "Raise priority" })).toBeVisible();
    await low.getByRole("button", { name: /^Clear priority/ }).click();
    await expect(page.getByText("1 post to prioritize")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("reading-list.png"), fullPage: true });
  });

  await test.step("select the rest in storage and clear their priority", async () => {
    await page.getByRole("link", { name: "Storage" }).click();
    const listed = page.getByRole("list", { name: "Prioritized posts" }).getByRole("listitem");
    await expect(listed).toHaveCount(ESSAY_COUNT - 1);
    await listed.first().click();
    await expect(page.getByText("1 selected")).toBeVisible();
    await page.getByRole("button", { name: "Prioritized: Last 7 days" }).click();
    await expect(page.getByRole("button", { name: "Last 30 days" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("storage.png"), fullPage: true });
    await page.getByRole("button", { name: "Last 30 days" }).click();
    await expect(page.getByRole("button", { name: "Prioritized: Last 30 days" })).toBeVisible();
    await expect(page.getByText("1 selected")).toBeHidden();
    await page.getByRole("checkbox", { name: "Select all" }).click();
    await page.getByRole("button", { name: `Clear priority of ${ESSAY_COUNT - 1} posts` }).click();
    await expect(page.getByText("You didn't prioritize any posts on these dates.")).toBeVisible();
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page.getByText(`${ESSAY_COUNT - 1} posts to prioritize`)).toBeVisible();
  });

  await test.step("be asked prominently again after clearing when posts were last prioritized", async () => {
    await page.getByRole("link", { name: "Storage" }).click();
    const lastPrioritized = page.getByRole("region", { name: "Last prioritized" });
    await expect(lastPrioritized).toContainText("Today at");
    await page.screenshot({ path: test.info().outputPath("last-prioritized.png"), fullPage: true });
    await page.getByRole("button", { name: "Clear last prioritized" }).click();
    await expect(lastPrioritized).toContainText("Never");
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page.getByRole("heading", { name: `Prioritize ${ESSAY_COUNT - 1} posts` })).toBeVisible();
  });

  await test.step("prioritize older posts by changing the dates", async () => {
    await page.getByRole("button", { name: "Start" }).click();
    for (let position = 1; position < ESSAY_COUNT; position += 1) {
      await expect(page.getByText(`${position} of ${ESSAY_COUNT - 1}`)).toBeVisible();
      await press(page, "a");
    }
    await expect(page.getByText("You're all caught up!")).toBeVisible();

    await page.getByRole("button", { name: "Inbox dates: Last 7 days" }).click();
    await expect(page.getByRole("button", { name: "Last 30 days" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("dates.png") });
    await page.getByRole("button", { name: "Last 30 days" }).click();
    await expect(page.getByText("1 post to prioritize")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("compact.png") });
    await page.getByRole("button", { name: "Start" }).click();
    const olderTitle = await heading(page).innerText();
    await press(page, "w");
    await expect(page.getByText("You're all caught up!")).toBeVisible();
    await expect(page.getByRole("button", { name: "Inbox dates: Last 30 days" })).toBeVisible();
    await expect(high.getByRole("link", { name: olderTitle, exact: true })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("caught-up.png") });
  });
});
