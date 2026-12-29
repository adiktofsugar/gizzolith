import { expect, it } from "vitest";
import { ColoredWordsPdf } from "../../../../reader-engine/test-support/ColoredWordsPdf.ts";
import { readPdfText } from "../pdf-text.ts";

const PAGES = 6;
const { pdf, words } = new ColoredWordsPdf([54, 318], 240, PAGES);

it("reads the words of every page", async () => {
  const page = words.map((word) => word.text).join(" ");
  expect(await readPdfText(pdf)).toBe(Array(PAGES).fill(page).join("\n"));
});

it("says why it can't read a damaged file", async () => {
  await expect(readPdfText(pdf.subarray(0, pdf.length / 2))).rejects.toThrow("damaged or incomplete");
});
