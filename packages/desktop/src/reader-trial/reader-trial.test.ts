import { expect, test } from "vitest";
import { createColoredWordsPdf } from "../../../reader-engine/test-support/colored-words-pdf.ts";
import { ReaderTrial } from "./reader-trial.ts";

const { pdf, words } = createColoredWordsPdf([54, 318], 240);
const SCREEN = { width: 800, height: 1200, dpi: 160 };

test("reports the tapped word and keeps it when tapped again on the reflowed page", async () => {
  const http = { get: async () => ({ status: 200, headers: {}, body: pdf, finalUrl: "" }) };
  const trial = new ReaderTrial(http);
  trial.setScreen(SCREEN);
  await trial.openAddress("https://example.com/sample.pdf");

  const word = words[200]!;
  trial.tap("original", { x: word.centerX, y: word.centerY });
  const tapped = trial.tapped!;
  expect(tapped.text).toBe(word.text);

  const { x, y, width, height } = tapped.reflowed;
  trial.tap("reflowed", { x: x + width / 2, y: y + height / 2 });
  expect(trial.tapped).toEqual(tapped);
});

test("reports a failed download", async () => {
  const http = { get: async () => ({ status: 404, headers: {}, body: new Uint8Array(), finalUrl: "" }) };
  await expect(new ReaderTrial(http).openAddress("https://example.com/missing.pdf")).rejects.toThrow("HTTP 404");
});
