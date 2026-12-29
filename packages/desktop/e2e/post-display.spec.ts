import { expect, type Page, test } from "@playwright/test";
import { FIXTURE_ORIGIN, LIBRARY_PDF, LIBRARY_PDF_PAGES } from "./fixture-sites.ts";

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

async function showSiteVersion(page: Page): Promise<void> {
  await page.getByRole("switch", { name: "Site version" }).click();
}

test("read a post natively", async ({ page, context }) => {
  await openPost(page, "Full essay");
  const article = page.getByRole("article");
  await expect(article.getByRole("img", { name: "A leaf" })).toHaveJSProperty("naturalWidth", 40);
  await expect(page).toHaveTitle("Feeds");

  const newTab = context.waitForEvent("page");
  await article.getByRole("link", { name: "a link" }).click();
  expect((await newTab).url()).toBe(`${FIXTURE_ORIGIN}/posts/elsewhere`);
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

test("switch between the feed's version and the web page's", async ({ page }) => {
  await openPost(page, "Teaser");
  const article = page.getByRole("article").first();
  await expect(article).toContainText("Read more");
  await page.getByRole("button", { name: "Show site version" }).click();
  await expect(article).toContainText("The rest of the story.");
  await expect(page.getByText("Site menu")).toBeHidden();

  await page.screenshot({ path: test.info().outputPath("site-version.png") });

  await page.getByRole("switch", { name: "Site version" }).click();
  await expect(article).toContainText("Read more");
});

test("go straight to the web page when the feed has no content", async ({ page }) => {
  await openPost(page, "Bare link");
  await expect(page.getByRole("article").first()).toContainText("The rest of the story.");
  await expect(page.getByRole("switch")).toHaveCount(0);
});

test("hide the switch when the web page has the same content", async ({ page }) => {
  const fetched = page.waitForResponse((response) => (response.request().postData() ?? "").includes("/posts/full"));
  await openPost(page, "Full essay");
  await fetched;
  await expect(page.getByRole("article").first()).toContainText("It begins");
  await expect(page.getByRole("switch")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show site version" })).toBeHidden();
});

test("say why an article couldn't be fetched, and retry with another timeout", async ({ page }) => {
  await openPost(page, "Unreliable");
  const problemButton = page.getByRole("button", { name: "Couldn't load the site version" });
  await expect(problemButton).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
  await problemButton.click();
  const problem = page.getByRole("alert");
  await expect(problem).toContainText("other side closed");

  const timeout = problem.getByLabel("Timeout (seconds)");
  await expect(timeout).toHaveValue("30");
  await timeout.fill("1");
  await problem.getByRole("button", { name: "Retry" }).click();
  await expect(problem).toContainText("The site took too long to answer");

  await timeout.fill("20");
  await timeout.press("Enter");
  await expect(page.getByRole("article").first()).toContainText("The rest of the story.");
  await expect(problem).toBeHidden();
});

test("say why a PDF can't be shown", async ({ page }) => {
  await openPost(page, "Damaged paper");
  await showSiteVersion(page);
  const problem = page.getByRole("alert").filter({ hasText: "Couldn't show this PDF" });
  await expect(problem).toContainText("The file is damaged or incomplete");
});

test("scroll through a PDF, and open the original of a tapped word", async ({ page }) => {
  await openPost(page, "Paper");
  await showSiteVersion(page);
  await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeVisible();

  const lastPage = page.getByRole("img", { name: `Page ${LIBRARY_PDF_PAGES}`, exact: true });
  await expect(async () => {
    await page.mouse.wheel(0, 1500);
    await expect(lastPage).toBeInViewport({ timeout: 200 });
  }).toPass();
  await expect(page.getByRole("img", { name: "Page 1", exact: true })).toBeHidden();

  const firstWord = LIBRARY_PDF.words[0]!;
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

test("keep the place in a PDF when the text size changes", async ({ page }) => {
  await openPost(page, "Paper");
  await showSiteVersion(page);
  const secondPage = page.getByRole("img", { name: "Page 2", exact: true });
  await expect(async () => {
    await page.mouse.wheel(0, 300);
    const box = await secondPage.boundingBox({ timeout: 200 });
    expect(box!.y).toBeLessThan(-300);
  }).toPass();
  await page.waitForTimeout(500);

  const textAtTop = async () => {
    await page.getByRole("button", { name: "Text settings" }).press("Escape");
    await page.mouse.click((await secondPage.boundingBox())!.x + 10, 10);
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
  for (let press = 0; press < 8; press++) await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await secondPage.boundingBox())?.height ?? 0).toBeGreaterThan(heightBefore * 1.2);
  await page.waitForTimeout(500);
  const after = await textAtTop();
  // Percent of the original page's height; a line is under 2.
  expect(Math.abs(after - before)).toBeLessThan(5);
});
