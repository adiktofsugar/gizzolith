import { expect, type Page } from "@playwright/test";
import { HEADER_HEIGHT } from "../src/display/header-height.ts";
import { addFeed } from "./add-feed.ts";
import { test } from "./app-test.ts";
import { FIXTURE_ORIGIN, LIBRARY_PDF, LIBRARY_PDF_PAGES } from "./fixture-sites.ts";
import { takeScreenshot } from "./screenshots.ts";
import { waitUntilStill } from "./wait-until-still.ts";

const PDF_PAGE_WIDTH = 612;
const BELOW_HEADER = HEADER_HEIGHT + 10;
/** Playwright would wait up to a second between turns of the wheel. */
const SCROLL_RETRIES = { intervals: [100] };

/** Playwright only knows the size of windows it opened itself. */
function windowHeight(page: Page): Promise<number> {
  return page.evaluate(() => window.innerHeight);
}

async function openPostWhereLeft(page: Page, title: string): Promise<void> {
  await page.goto("/feeds");
  const feedLink = page.getByRole("main").getByRole("link", { name: "Essays", exact: true });
  const loadedList = page.getByRole("main").getByRole("listitem").first();
  await expect(loadedList.or(page.getByText("Add a feed to get started."))).toBeVisible();
  // An earlier test may have added it.
  if (!(await feedLink.isVisible())) {
    await addFeed(page, `${FIXTURE_ORIGIN}/essays/feed`);
  }
  await feedLink.click();
  await page.getByRole("link", { name: title, exact: true }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 }).first()).toBeVisible();
}

/** Starts the post over, since an earlier test may have left it further on. */
async function openPost(page: Page, title: string): Promise<void> {
  await openPostWhereLeft(page, title);
  // What's in view at first counts as read, but not until the post is measured.
  await waitUntilStill(page);
  const reset = page.getByRole("button", { name: "Reset to 0% read" });
  if (await reset.isDisabled()) return;
  await reset.click();
  await expect(reset).toBeDisabled();
  await expect.poll(() => scrollTop(page)).toBe(0);
}

function scrollTop(page: Page): Promise<number> {
  return page.evaluate(() => window.scrollY);
}

/**
 * How many pages of a PDF, or how much of an article, are above the bottom of the window. The scroll position won't
 * do, because the height of a PDF's pages is a guess until they're drawn.
 */
function amountAbove(page: Page): Promise<number> {
  return page.evaluate(() => {
    const parts = [...document.querySelectorAll<HTMLElement>("[data-index], article")];
    const partAtBottom = parts.findLast((part) => part.getBoundingClientRect().top < window.innerHeight);
    if (!partAtBottom) return 0;
    const { top, height } = partAtBottom.getBoundingClientRect();
    return Number(partAtBottom.dataset.index ?? 0) + (window.innerHeight - top) / height;
  });
}

test("read a post natively", async ({ page, expectToOpenLink }) => {
  await openPost(page, "Full essay");
  const article = page.getByRole("article");
  await expect(article.getByRole("img", { name: "A leaf" })).toHaveJSProperty("naturalWidth", 40);
  await expect(page).toHaveTitle("Feeds");

  const openLink = () => article.getByRole("link", { name: "a link" }).click();
  await expectToOpenLink(`${FIXTURE_ORIGIN}/posts/elsewhere`, openLink);
});

test("read a footnote without losing the place", async ({ page }) => {
  await openPost(page, "Full essay");
  const article = page.getByRole("article");
  const reference = article.getByRole("link", { name: "1" });
  const drawer = page.getByRole("dialog", { name: "Footnote 1" });

  await reference.click();
  await expect(drawer.getByText("The footnote.")).toBeInViewport();
  await expect(reference).toBeInViewport();
  await expect(article.getByText("The footnote.")).not.toBeInViewport();
  const drawerHeight = (await drawer.boundingBox())!.height;
  expect(drawerHeight).toBeLessThan(200);

  await page.mouse.click(5, 5);
  await expect(drawer).toBeHidden();
  await expect(reference).toBeInViewport();
});

test("read the web page when the feed only has a teaser, or switch to the feed's version", async ({ page }) => {
  await openPost(page, "Teaser");
  const article = page.getByRole("article").first();
  await expect(article).toContainText("The rest of the story.");
  await expect(page.getByText("Site menu")).toBeHidden();

  const options = page.getByRole("button", { name: "Options for Teaser" });
  const useFeed = page.getByRole("menuitem", { name: "Use feed content" });
  const useSite = page.getByRole("menuitem", { name: "Use site content" });
  await options.click();
  await expect(useSite).toBeDisabled();
  await takeScreenshot(page, "menu");
  await useFeed.click();
  await expect(article).toContainText("Read more");

  await page.reload();
  await expect(article).toContainText("Read more");
  await options.click();
  await expect(useFeed).toBeDisabled();
  await page.getByRole("menuitem", { name: "Recalculate content" }).click();
  await expect(article).toContainText("The rest of the story.");
});

test("go straight to the web page when the feed has no content", async ({ page }) => {
  await openPost(page, "Bare link");
  await expect(page.getByRole("article").first()).toContainText("The rest of the story.");
  await page.getByRole("button", { name: "Options for Bare link" }).click();
  await expect(page.getByRole("menuitem", { name: "Use feed content" })).toBeDisabled();
});

test("say why a post can't be shown, which its feed's version can replace", async ({ page }) => {
  await openPost(page, "Damaged paper");
  const problem = page.getByRole("alert").filter({ hasText: "Couldn't get this post's content" });
  await expect(problem).toContainText("The file is damaged or incomplete");
  await takeScreenshot(page, "problem");
  await problem.getByRole("button", { name: "Try again" }).click();
  await expect(problem).toContainText("The file is damaged or incomplete");

  await page.getByRole("button", { name: "Options for Damaged paper" }).click();
  await page.getByRole("menuitem", { name: "Use feed content" }).click();
  await expect(page.getByRole("article").first()).toContainText("A paper");
  await page.getByRole("button", { name: "Options for Damaged paper" }).click();
  await page.getByRole("menuitem", { name: "Recalculate content" }).click();
  await expect(problem).toBeVisible();
});

test("read articles with images, and a PDF, while their site is down", async ({ page, expectToOpenImage, request }) => {
  const leaf = page.getByRole("article").getByRole("img", { name: "A leaf" });
  await openPost(page, "Full essay");
  await expect(leaf).toHaveAttribute("src", /^data:image\/svg/);
  await openPost(page, "Teaser");
  await expect(page.getByRole("article").first()).toBeVisible();
  await openPost(page, "Paper");
  await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeVisible();

  await request.get(`${FIXTURE_ORIGIN}/go-offline`);
  try {
    await openPost(page, "Full essay");
    await expect(leaf).toHaveJSProperty("naturalWidth", 40);
    const requested = await request.get(`${FIXTURE_ORIGIN}/requested-paths`);
    expect(await requested.json()).not.toContain("/leaf.svg");
    expect(await requested.json()).not.toContain("/posts/full");
    await expectToOpenImage(() => page.getByRole("img", { name: "A dot" }).click());
    await openPost(page, "Teaser");
    await expect(page.getByRole("article").first()).toContainText("The rest of the story.");
    await openPost(page, "Paper");
    await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeVisible();
  } finally {
    await request.get(`${FIXTURE_ORIGIN}/reset`);
  }
});

test("scroll through a PDF, and open the original of a tapped word", async ({ page }) => {
  await openPost(page, "Paper");
  await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeVisible();

  const lastPage = page.getByRole("img", { name: `Page ${LIBRARY_PDF_PAGES}`, exact: true });
  await expect(async () => {
    await page.mouse.wheel(0, 1500);
    await expect(lastPage).toBeInViewport({ timeout: 200 });
  }).toPass(SCROLL_RETRIES);
  await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeHidden();

  const firstWord = LIBRARY_PDF.words[0]!;
  const peekToggle = page.getByRole("button", { name: "Peek at original" });
  await lastPage.click({ position: { x: 10, y: 5 } });
  await expect(page.getByRole("dialog")).toBeHidden();

  await peekToggle.click();
  await expect(peekToggle).toHaveAttribute("aria-pressed", "true");
  await takeScreenshot(page, "peek-mode");
  await lastPage.click({ position: { x: 10, y: 5 } });
  await expect(page.getByRole("dialog")).toContainText(`Page ${LIBRARY_PDF_PAGES}: ${firstWord.text}`);
  const highlight = page.getByTestId("Original page highlight");
  await expect(highlight).toBeInViewport();
  const original = (await page.getByRole("img", { name: "Original page" }).boundingBox())!;
  const highlighted = (await highlight.boundingBox())!;
  const scale = original.width / PDF_PAGE_WIDTH;
  const highlightedCenter = (highlighted.x + highlighted.width / 2 - original.x) / scale;
  expect(Math.abs(highlightedCenter - firstWord.centerX)).toBeLessThan(2);
});

test("read a footnote in a PDF, and see it on the original page", async ({ page }) => {
  await openPost(page, "Annotated paper");
  const marker = page.getByRole("button", { name: "Footnote 1" });
  await expect(marker).toBeVisible();
  await takeScreenshot(page, "marker");

  await marker.click();
  const drawer = page.getByRole("dialog", { name: "Footnote 1" });
  await expect(drawer).toContainText("Mostly oak. See https://trees.example/oak for how to tell.");
  await expect(drawer.getByRole("link")).toHaveAttribute("href", "https://trees.example/oak");
  await expect(drawer).toBeInViewport({ ratio: 1 });
  await takeScreenshot(page, "footnote");

  await drawer.getByRole("button", { name: "See original" }).click();
  await expect(page.getByRole("dialog", { name: "Page 1: Footnote 1" })).toBeVisible();
  await expect(page.getByTestId("Original page highlight")).toBeInViewport();
});

test("read what a PDF cites when it has no links, and step through a range", async ({ page }) => {
  await openPost(page, "Citing paper");
  const marks = page.getByRole("button", { name: "Reference 1", exact: true });
  await expect(marks).toHaveCount(2);
  await takeScreenshot(page, "marks");

  await marks.first().click();
  const single = page.getByRole("dialog", { name: "Reference 1", exact: true });
  await expect(single).toContainText("A. Gardener. Leaves of the north.");
  await expect(single.getByRole("button", { name: "Next reference" })).toHaveCount(0);
  await single.getByRole("button", { name: "Close note" }).click();
  await expect(single).toBeHidden();

  await marks.last().click();
  const next = page.getByRole("button", { name: "Next reference" });
  const previous = page.getByRole("button", { name: "Previous reference" });
  await expect(page.getByRole("dialog", { name: "Reference 1 (1 of 3)" })).toBeInViewport({ ratio: 1 });
  await expect(previous).toBeDisabled();
  await waitUntilStill(page);
  const nextBefore = await next.boundingBox();
  await next.click();
  await expect(page.getByRole("dialog", { name: "Reference 2 (2 of 3)" })).toContainText("Storms and gardens");
  await next.click();
  const last = page.getByRole("dialog", { name: "Reference 3 (3 of 3)" });
  await expect(last.getByText("The patient rake")).toBeVisible();
  await expect(last.getByText("Storms and gardens")).toBeHidden();
  await expect(next).toBeDisabled();
  expect(await next.boundingBox()).toEqual(nextBefore);
  await takeScreenshot(page, "last-of-range");
  await previous.click();
  await page.getByRole("button", { name: "See original" }).click();
  await expect(page.getByRole("dialog", { name: "Page 1: Reference 2" })).toBeVisible();
  await expect(page.getByTestId("Original page highlight")).toBeInViewport();
});

test("open the number that was tapped in a list of citations", async ({ page }) => {
  await openPost(page, "Citing paper");
  await page.getByRole("button", { name: "Reference 3", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Reference 3 (2 of 2)" })).toContainText("The patient rake");
});

test("find the PDF settings that are rarely needed under Advanced", async ({ page }) => {
  await openPost(page, "Paper");
  const firstPage = page.getByRole("img", { name: "Page 1", exact: true });
  await expect(firstPage).toBeVisible();
  await page.getByRole("button", { name: "Text settings" }).click();
  const columns = page.getByRole("radiogroup", { name: "Most columns to look for" });
  await expect(columns).toBeHidden();
  await page.getByRole("button", { name: "Advanced" }).click();
  await expect(columns).toBeVisible();
  await expect(page.getByRole("slider", { name: "Margin" })).toBeVisible();
  await waitUntilStill(page);
  await takeScreenshot(page, "advanced");
  const settings = (await page.getByRole("dialog").boundingBox())!;
  expect(settings.y + settings.height).toBeLessThanOrEqual(await windowHeight(page));
  const footer = (await page.getByRole("contentinfo").boundingBox())!;
  const isOverFooter = await page.getByRole("dialog").evaluate((dialog, y) => {
    const { left, width } = dialog.getBoundingClientRect();
    return dialog.contains(document.elementFromPoint(left + width / 2, y));
  }, footer.y + 5);
  expect(isOverFooter).toBe(true);

  const heightBefore = (await firstPage.boundingBox())!.height;
  await columns.getByText("1", { exact: true }).click();
  await expect.poll(async () => (await firstPage.boundingBox())?.height ?? heightBefore).not.toBe(heightBefore);
});

test("keep the place in a PDF when the text size changes", async ({ page }) => {
  await openPost(page, "Paper");
  const secondPage = page.getByRole("img", { name: "Page 2", exact: true });
  await expect(async () => {
    await page.mouse.wheel(0, 300);
    const box = await secondPage.boundingBox({ timeout: 200 });
    expect(box!.y).toBeLessThan(-300);
  }).toPass(SCROLL_RETRIES);
  await waitUntilStill(page);

  await page.getByRole("button", { name: "Peek at original" }).click();
  const textAtTop = async () => {
    await page.getByRole("button", { name: "Text settings" }).press("Escape");
    await page.mouse.click((await secondPage.boundingBox())!.x + 10, BELOW_HEADER);
    const highlight = page.getByTestId("Original page highlight");
    await expect(highlight).toBeVisible();
    const style = await highlight.evaluate((element) => ({ left: element.style.left, top: parseFloat(element.style.top) }));
    const isLeftColumn = parseFloat(style.left) < 50;
    await page.getByRole("dialog").getByRole("button").first().click();
    await expect(page.getByRole("dialog")).toBeHidden();
    return style.top + (isLeftColumn ? 0 : 100);
  };
  const heightBefore = (await secondPage.boundingBox())!.height;
  const before = await textAtTop();

  await page.getByRole("button", { name: "Text settings" }).click();
  await page.getByRole("slider", { name: "Font size" }).focus();
  for (let press = 0; press < 8; press += 1) await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await secondPage.boundingBox())?.height ?? 0).toBeGreaterThan(heightBefore * 1.2);
  await waitUntilStill(page);
  const after = await textAtTop();
  // Percent of the original page's height; a line is under 2.
  expect(Math.abs(after - before)).toBeLessThan(5);
});

test("remember how much of a post was read", async ({ page }) => {
  const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Paper", exact: true }) });
  await openPost(page, "Paper");
  const done = page.getByRole("button", { name: "Done: Paper" });
  await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeVisible();
  await expect(async () => {
    await page.mouse.wheel(0, 1500);
    await expect(done).toBeInViewport({ timeout: 200 });
  }).toPass(SCROLL_RETRIES);
  // Leaving straight away still counts what was scrolled past.
  await page.getByRole("link", { name: "Back to posts" }).click();
  await expect(row).toContainText("100% read");

  await openPostWhereLeft(page, "Paper");
  await expect(page.getByRole("img", { name: `Page ${LIBRARY_PDF_PAGES}`, exact: true })).toBeInViewport();
  await waitUntilStill(page);
  await page.getByRole("link", { name: "Back to posts" }).click();
  await expect(row).toContainText("100% read");
});

for (const { title, length } of [
  { title: "Full essay", length: 1 },
  { title: "Paper", length: LIBRARY_PDF_PAGES },
]) {
  test(`open "${title}" where it was left, and skip to the furthest read`, async ({ page }) => {
    const footer = page.getByRole("contentinfo");
    const skip = page.getByRole("button", { name: "Go to furthest read" });
    const leave = async () => {
      await waitUntilStill(page);
      const left = await amountAbove(page);
      await page.getByRole("link", { name: "Back to posts" }).click();
      await expect(footer).toBeHidden();
      return left;
    };
    const expectToBeNear = async (place: number, tolerance = 0.02) => {
      await waitUntilStill(page);
      expect(Math.abs((await amountAbove(page)) - place)).toBeLessThan(tolerance);
    };
    // The furthest point is saved as a whole percentage, so it can be half a percent off.
    const furthestTolerance = 0.005 * length + 0.02;

    await openPost(page, title);
    await expect(page.getByRole("article").or(page.getByRole("img", { name: "Page 1", exact: true })).first()).toBeVisible();
    await page.mouse.move(400, 300);
    await expect(async () => {
      await page.mouse.wheel(0, 500);
      const percent = Number.parseInt(await footer.getByText("% read").innerText());
      expect(percent).toBeGreaterThan(60);
    }).toPass(SCROLL_RETRIES);
    const furthest = await leave();

    await openPostWhereLeft(page, title);
    await expectToBeNear(furthest);
    await expect(skip).toBeHidden();
    const scrollBefore = await scrollTop(page);
    await page.mouse.wheel(0, -0.7 * scrollBefore);
    await expect.poll(() => scrollTop(page)).toBeLessThan(scrollBefore);
    const earlier = await leave();
    expect(earlier).toBeLessThan(furthest * 0.6);

    await openPostWhereLeft(page, title);
    await expectToBeNear(earlier);
    await expect(skip).toBeInViewport({ ratio: 1 });
    await takeScreenshot(page, "skip");
    await page.mouse.wheel(0, 100);
    await expect(skip).toBeHidden();
    await leave();

    await openPostWhereLeft(page, title);
    await skip.click();
    await expect(skip).toBeHidden();
    await expectToBeNear(furthest, furthestTolerance);
  });
}

test("keep tags and the percentage in view while reading", async ({ page }) => {
  await openPost(page, "Full essay");
  // The first screen only counts when a post is opened, not after starting over.
  await openPostWhereLeft(page, "Full essay");
  const footer = page.getByRole("contentinfo");
  const tags = footer.getByRole("combobox", { name: "Tags" });
  const percent = async () => Number.parseInt(await footer.getByText("% read").innerText());
  await expect(footer).toBeInViewport({ ratio: 1 });
  // The percentage may be from an earlier test, and shows before there's anything to scroll.
  await expect(page.getByRole("article").first()).toContainText("Leaves gather");
  await expect.poll(percent).toBeGreaterThan(0);
  const atStart = await percent();
  expect(atStart).toBeLessThan(100);

  await page.mouse.move(400, 300);
  await page.mouse.wheel(0, 400);
  await expect.poll(percent).toBeGreaterThan(atStart);
  await expect(footer).toBeInViewport({ ratio: 1 });
  await expect(footer).not.toHaveAttribute("data-at-end");
  await takeScreenshot(page, "reading");
  await tags.fill("leaves");
  await tags.press("Enter");
  await expect(footer.getByText("leaves", { exact: true })).toBeVisible();
  await takeScreenshot(page, "footer");

  const done = page.getByRole("button", { name: "Done: Full essay" });
  await tags.blur();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(footer).toContainText("100% read");
  const doneBox = (await done.boundingBox())!;
  const footerBox = (await footer.boundingBox())!;
  const gap = footerBox.y - (doneBox.y + doneBox.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(40);
  expect(footerBox.y + footerBox.height).toBeLessThan((await windowHeight(page)) - 50);
  await expect(footer).toHaveAttribute("data-at-end");
  await expect(page.getByRole("link", { name: "Back to posts" })).toBeInViewport();
  await done.hover();
  await takeScreenshot(page, "end");
});

for (const title of ["Paper", "Annotated paper"]) {
  test(`start "${title}" over`, async ({ page }) => {
    // A post that fits in the window only counts as read if it hasn't been started over since it was opened.
    await openPostWhereLeft(page, title);
    const footer = page.getByRole("contentinfo");
    const reset = page.getByRole("button", { name: "Reset to 0% read" });
    await waitUntilStill(page);
    await expect(async () => {
      await page.mouse.wheel(0, 1500);
      await expect(reset).toBeInViewport({ timeout: 200 });
      await expect(footer).toContainText("100% read", { timeout: 200 });
    }).toPass(SCROLL_RETRIES);
    await takeScreenshot(page, "reset");

    // What's left of the last turn of the wheel would move the page again after the reset.
    await waitUntilStill(page);
    await reset.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await waitUntilStill(page);
    await expect(footer.getByText("0% read", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Back to posts" }).click();
    const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });
    await expect(row).toBeVisible();
    await expect(row).not.toContainText("% read");
  });
}
