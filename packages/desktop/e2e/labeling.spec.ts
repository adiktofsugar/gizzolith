import { expect, type Page, test } from "@playwright/test";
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

test("clear the inbox by keyboard, then browse, reprioritize and unlabel", async ({ page, request }) => {
  await request.get(`${FIXTURE_ORIGIN}/reset`);
  await page.goto("/");
  await page.getByRole("button", { name: "Add feed" }).click();
  await page.getByLabel("Feed or website address").fill(`${FIXTURE_ORIGIN}/essays/feed`);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("heading", { name: `${ESSAY_COUNT} posts to label` })).toBeVisible();
  await expect(page.getByText("Couldn't get 2 posts from this week.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("inbox.png") });

  await page.reload();
  await expect(page.getByRole("button", { name: "Start" })).toBeFocused();
  await press(page, "Enter");
  await expect(page.getByText(`1 of ${ESSAY_COUNT}`)).toBeVisible();
  const firstTitle = await heading(page).innerText();

  await test.step("label the first post as high", async () => {
    await expect(page.getByText(WORD_COUNT)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("excitement.png") });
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

  await test.step("label the rest", async () => {
    for (let position = 2; position <= ESSAY_COUNT; position++) {
      await expect(page.getByText(`${position} of ${ESSAY_COUNT}`)).toBeVisible();
      await expect(page.getByText(WORD_COUNT)).toBeVisible();
      await press(page, "d");
    }
    await expect(page.getByRole("heading", { name: "Your inbox is clear" })).toBeVisible();
    await expect(page.getByRole("button", { name: /random/ })).toBeVisible();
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
    await page.getByRole("link", { name: "Priorities" }).click();
    const lower = { name: `Lower priority: ${firstTitle}`, exact: true };
    await expect(high.getByRole("button", { name: `Raise priority: ${firstTitle}`, exact: true })).toBeDisabled();
    await high.getByRole("button", lower).click();
    await page.getByRole("region", { name: "Mediocre" }).getByRole("button", lower).click();
    await expect(low.getByRole("link", { name: firstTitle, exact: true })).toBeVisible();
    await expect(low.getByRole("button", lower)).toBeDisabled();
  });

  await test.step("clear a label, which puts the post back in the inbox", async () => {
    await low.getByRole("link", { name: firstTitle, exact: true }).click();
    await page.getByRole("button", { name: `Options for ${firstTitle}`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Clear label" }).click();
    await page.getByRole("link", { name: "Back to posts" }).click();
    await expect(low.getByText("No posts here.")).toBeVisible();
    await page.getByRole("link", { name: "Inbox" }).click();
    await expect(page.getByRole("heading", { name: "1 post to label" })).toBeVisible();
  });

  await test.step("see why a post failed, and try again from the list", async () => {
    await page.getByRole("link", { name: "Posts", exact: true }).click();
    const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Unreliable", exact: true }) });
    await expect(row).toContainText("Failed");
    await row.getByRole("button", { name: "Why it failed: Unreliable" }).click();
    await expect(page.getByText("other side closed")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("failed.png") });
    await page.keyboard.press("Escape");
    await row.getByRole("button", { name: "Try again: Unreliable" }).click();
    await expect(row.getByText(WORD_COUNT)).toBeVisible();
    await page.getByRole("link", { name: "Inbox" }).click();
    await expect(page.getByRole("heading", { name: "2 posts to label" })).toBeVisible();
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
    await expect(page.getByRole("heading", { name: "1 post to label" })).toBeVisible();
    await page.getByRole("link", { name: "Priorities" }).click();
    const mediocre = page.getByRole("region", { name: "Mediocre" }).getByRole("listitem");
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 2);
    await mediocre.first().getByRole("button", { name: /^Done/ }).click();
    await expect(mediocre).toHaveCount(ESSAY_COUNT - 3);
    await page.screenshot({ path: test.info().outputPath("priorities.png") });
  });

  await test.step("bring a finished post back from the history", async () => {
    await page.getByRole("link", { name: "History" }).click();
    await page.getByRole("button", { name: /^Not done/ }).first().click();
    await page.getByRole("link", { name: "Priorities" }).click();
    await expect(page.getByRole("region", { name: "Mediocre" }).getByRole("listitem")).toHaveCount(ESSAY_COUNT - 2);
  });
});
