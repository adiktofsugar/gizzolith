import { ReflowEngine } from "@feed-reader/reader-engine";
import { expect, test } from "vitest";
import { createColoredWordsPdf } from "../../../../reader-engine/test-support/colored-words-pdf.ts";
import { PdfReaderStore } from "../PdfReaderStore.ts";

const { pdf, words } = createColoredWordsPdf([54, 318], 240);
const SCREEN = { width: 800, height: 1200, dpi: 160 };

test("reports the tapped word and keeps it when tapped again on the reflowed page", async () => {
  const reader = new PdfReaderStore(await ReflowEngine.load());
  reader.setScreen(SCREEN);
  reader.open(pdf);

  const word = words[200]!;
  reader.tap("original", { x: word.centerX, y: word.centerY });
  const tapped = reader.tapped!;
  expect(tapped.text).toBe(word.text);

  const { x, y, width, height } = tapped.reflowed;
  reader.tap("reflowed", { x: x + width / 2, y: y + height / 2 });
  expect(reader.tapped).toEqual(tapped);
});
