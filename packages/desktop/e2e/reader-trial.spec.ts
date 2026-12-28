import { expect, type Page, test } from "@playwright/test";
import { createColoredWordsPdf } from "../../reader-engine/test-support/colored-words-pdf.ts";

const { pdf, words } = createColoredWordsPdf([54, 318], 240);
const firstWord = words[0]!;
const lastWord = words.at(-1)!;

async function centerOfHighlight(page: Page, pageLabel: string) {
  const box = await page.getByTestId(`${pageLabel} highlight`).boundingBox();
  if (!box) throw new Error(`${pageLabel} has no highlight`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("a word tapped on one page is found on the other", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Reader trial" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose file" }).click();
  await (await chooser).setFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) });

  const original = page.getByRole("img", { name: "Original page" });
  const status = page.getByRole("status");
  await expect(original).toBeVisible();

  for (const word of [firstWord, lastWord]) {
    await original.scrollIntoViewIfNeeded();
    const shown = (await original.boundingBox())!;
    const cssPixelsPerPoint = shown.width / 612;
    await original.click({ position: { x: word.centerX * cssPixelsPerPoint, y: word.centerY * cssPixelsPerPoint } });
    await expect(status).toHaveText(`Tapped: ${word.text}`);
    await expect(page.getByTestId("Original page highlight")).toBeVisible();

    await page.getByTestId("Reflowed page highlight").scrollIntoViewIfNeeded();
    const onReflowed = await centerOfHighlight(page, "Reflowed page");
    const originalBefore = await page.getByTestId("Original page highlight").getAttribute("style");
    await page.mouse.click(onReflowed.x, onReflowed.y);
    await expect(status).toHaveText(`Tapped: ${word.text}`);
    expect(await page.getByTestId("Original page highlight").getAttribute("style")).toBe(originalBefore);
  }
});

test("larger text makes the reflowed page taller", async ({ page }) => {
  await page.goto("/reader-trial");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose file" }).click();
  await (await chooser).setFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) });

  const reflowed = page.getByRole("img", { name: "Reflowed page" });
  await expect(reflowed).toBeVisible();
  const heightBefore = Number(await reflowed.getAttribute("height"));
  await page.getByRole("slider", { name: "Font size" }).focus();
  for (let press = 0; press < 8; press++) await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Number(await reflowed.getAttribute("height"))).toBeGreaterThan(heightBefore);
});
