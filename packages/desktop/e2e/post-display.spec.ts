import { expect, type Locator, type Page, test } from "@playwright/test";
import { FIXTURE_ORIGIN, LIBRARY_PDF } from "./fixture-sites.ts";

const PDF_PAGE_WIDTH = 612;

async function openPost(page: Page, title: string): Promise<void> {
  await page.goto("/");
  const link = page.getByRole("link", { name: title, exact: true });
  const loadedList = page.getByRole("main").getByRole("listitem").first();
  await expect(loadedList.or(page.getByText("Add a feed to get started."))).toBeVisible();
  // An earlier test may have added it.
  if (!(await link.isVisible())) {
    await page.getByRole("button", { name: "Add feed" }).click();
    await page.getByLabel("Feed or website address").fill(`${FIXTURE_ORIGIN}/essays/feed`);
    await page.getByRole("button", { name: "Add", exact: true }).click();
  }
  await link.click();
  await expect(page.getByRole("heading", { name: title, level: 1 }).first()).toBeVisible();
}

async function chooseView(page: Page, name: string): Promise<void> {
  await page.getByRole("radiogroup", { name: "View" }).getByText(name).click();
}

async function hasColor(canvas: Locator, color: [number, number, number]): Promise<boolean> {
  return canvas.evaluate((element, [red, green, blue]) => {
    const { width, height } = element as HTMLCanvasElement;
    const { data } = (element as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height);
    for (let start = 0; start < data.length; start += 4) {
      if (data[start] === red && data[start + 1] === green && data[start + 2] === blue) return true;
    }
    return false;
  }, color);
}

test("read a post natively", async ({ page, context }) => {
  await openPost(page, "Full essay");
  const article = page.getByRole("article");
  await expect(article.getByRole("img", { name: "A leaf" })).toHaveJSProperty("naturalWidth", 40);
  await expect(page).toHaveTitle("Feeds");

  await article.getByRole("link", { name: "1" }).click();
  await expect(article.getByText("The footnote.")).toBeInViewport();

  const newTab = context.waitForEvent("page");
  await article.getByRole("link", { name: "a link" }).click();
  expect((await newTab).url()).toBe(`${FIXTURE_ORIGIN}/posts/elsewhere`);
});

test("read a post as KOReader pages", async ({ page, context }) => {
  await openPost(page, "Full essay");
  await chooseView(page, "KOReader");
  const canvas = page.getByRole("img", { name: "Article page" });
  await expect(page.getByText(/Page 1 of \d+/)).toBeVisible();
  expect(await hasColor(canvas, [0, 128, 0])).toBe(true);

  const shown = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: shown.width - 5, y: shown.height / 2 } });
  await expect(page.getByText(/Page 2 of/)).toBeVisible();
  await canvas.click({ position: { x: 5, y: shown.height / 2 } });
  await expect(page.getByText(/Page 1 of/)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/Page 2 of/)).toBeVisible();

  const countPages = async () => Number((await page.getByText(/Page \d+ of/).innerText()).split(" of ")[1]);
  const pagesBefore = await countPages();
  await page.getByRole("slider", { name: "Font size" }).focus();
  for (let press = 0; press < 8; press++) await page.keyboard.press("ArrowUp");
  await expect.poll(countPages).toBeGreaterThan(pagesBefore);

  await page.reload();
  await expect(page.getByText(/Page 1 of/)).toBeVisible();
  // The first line reads "It begins1 with a link.", inside the default margin.
  const newTab = context.waitForEvent("page");
  const firstLineY = 32;
  for (let x = 90; x < 220 && context.pages().length === 1; x += 15) {
    await canvas.click({ position: { x, y: firstLineY } });
    await page.waitForTimeout(100);
  }
  expect((await newTab).url()).toBe(`${FIXTURE_ORIGIN}/posts/elsewhere`);
});

test("fetch the article when the feed only teases it", async ({ page }) => {
  await openPost(page, "Teaser");
  await expect(page.getByRole("article").first()).toContainText("The rest of the story.");
  await expect(page.getByText("Site menu")).toBeHidden();
});

test("read a PDF, and find a tapped word on the other page", async ({ page }) => {
  await openPost(page, "Paper");
  const reflowed = page.getByRole("img", { name: "Reflowed page" });
  await expect(reflowed).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "View" })).toBeHidden();
  await page.getByRole("switch", { name: "Compare with original" }).click();
  const original = page.getByRole("img", { name: "Original page" });
  const status = page.getByRole("status");

  for (const word of [LIBRARY_PDF.words[0]!, LIBRARY_PDF.words.at(-1)!]) {
    await original.scrollIntoViewIfNeeded();
    const scale = (await original.boundingBox())!.width / PDF_PAGE_WIDTH;
    await original.click({ position: { x: word.centerX * scale, y: word.centerY * scale } });
    await expect(status).toHaveText(`Tapped: ${word.text}`);

    const onOriginal = page.getByTestId("Original page highlight");
    const placeBefore = await onOriginal.getAttribute("style");
    const onReflowed = page.getByTestId("Reflowed page highlight");
    await onReflowed.scrollIntoViewIfNeeded();
    const box = (await onReflowed.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(status).toHaveText(`Tapped: ${word.text}`);
    expect(await onOriginal.getAttribute("style")).toBe(placeBefore);
  }
});
