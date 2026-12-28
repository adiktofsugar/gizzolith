import { beforeAll, describe, expect, test } from "vitest";
import { type ColoredWord, createColoredWordsPdf } from "../test-support/colored-words-pdf.ts";
import { centerOf, type Point } from "./geometry.ts";
import { type PageImage, PdfFile } from "./pdf-file.ts";
import { type ReflowedPage, ReflowEngine, sourceZoom } from "./reflow-engine.ts";
import { DEFAULT_REFLOW_SETTINGS, type ReflowSettings } from "./reflow-settings.ts";

const SCREEN = { width: 800, dpi: 160 };
const TWO_COLUMNS = { lefts: [54, 318], width: 240 };
// Antialiasing and resampling blend ink with the white around it, but a word's darkest pixel stays close to its color.
const COLOR_TOLERANCE = 7;

let engine: ReflowEngine;
beforeAll(async () => {
  engine = await ReflowEngine.load();
});

function reflowSample(changes: Partial<ReflowSettings> = {}, cropLeft = 0) {
  const { pdf, words } = createColoredWordsPdf(TWO_COLUMNS.lefts, TWO_COLUMNS.width);
  const file = new PdfFile(pdf);
  const settings = { ...DEFAULT_REFLOW_SETTINGS, ...changes };
  const page = file.pageBox(0);
  const area = { ...page, x: cropLeft, width: page.width - cropLeft };
  const image = file.renderPage(0, area, sourceZoom(area, settings, SCREEN));
  const reflowed = engine.reflow(image, settings, SCREEN);
  file.close();
  return { words, image, reflowed };
}

function darkestColorNear(reflowed: ReflowedPage, center: Point): number[] {
  let darkest = [255, 255, 255];
  const total = (color: number[]) => color.reduce((sum, level) => sum + level, 0);
  for (let y = Math.round(center.y) - 4; y <= center.y + 4; y++) {
    for (let x = Math.round(center.x) - 8; x <= center.x + 8; x++) {
      const start = (y * reflowed.width + x) * 4;
      const color = [...reflowed.pixels.subarray(start, start + 3)];
      if (total(color) < total(darkest)) darkest = color;
    }
  }
  return darkest;
}

function colorDifference(actual: number[], word: ColoredWord): number {
  return Math.max(...word.color.map((level, channel) => Math.abs(level - actual[channel]!)));
}

function nearestWord(words: ColoredWord[], point: Point): ColoredWord {
  const distance = (word: ColoredWord) => Math.hypot(word.centerX - point.x, word.centerY - point.y);
  return words.reduce((nearest, word) => (distance(word) < distance(nearest) ? word : nearest));
}

describe("ReflowEngine", () => {
  test.each([
    ["default settings", {}, 0],
    ["larger text", { fontSize: 1.6 }, 0],
    ["higher quality", { quality: 1.5 }, 0],
    ["a cropped page", {}, 40],
  ] as const)("maps every word both ways with %s", (_name, changes, cropLeft) => {
    const { words, reflowed } = reflowSample(changes, cropLeft);
    const mistakes = words.filter((word) => {
      const original = { x: word.centerX, y: word.centerY };
      const onReflowed = reflowed.positions.toReflowed(original)!;
      const backOnOriginal = reflowed.positions.toOriginal(onReflowed)!;
      const hasSameColor = colorDifference(darkestColorNear(reflowed, onReflowed), word) <= COLOR_TOLERANCE;
      return !hasSameColor || nearestWord(words, backOnOriginal) !== word;
    });
    expect(mistakes).toEqual([]);
  });

  test("reads the left column before the right one", () => {
    const { words, reflowed } = reflowSample();
    const reflowedTops = words.map(
      (word) => centerOf(reflowed.positions.pieceAt("original", { x: word.centerX, y: word.centerY })!.reflowed).y,
    );
    const outOfOrder = reflowedTops.filter((top, index) => index > 0 && top < reflowedTops[index - 1]! - 5);
    expect(outOfOrder).toEqual([]);
  });

  test("fits the screen's width and grows taller with larger text", () => {
    const normal = reflowSample().reflowed;
    const large = reflowSample({ fontSize: 1.6 }).reflowed;
    expect(normal.width).toBe(SCREEN.width);
    expect(large.width).toBe(SCREEN.width);
    expect(large.height).toBeGreaterThan(normal.height);
  });

  test.each([0, 0.1])("leaves no blank space above or below with a margin of %s", (pageMargin) => {
    const { width, height, pixels } = reflowSample({ pageMargin }).reflowed;
    const bytesPerRow = width * 4;
    const hasInk = (row: number) => pixels.subarray(row * bytesPerRow, (row + 1) * bytesPerRow).some((level) => level < 255);
    expect(hasInk(0)).toBe(true);
    expect(hasInk(height - 1)).toBe(true);
  });

  test("gives a blank page no height", () => {
    const pixels = new Uint8Array(600 * 800 * 3).fill(255);
    const image: PageImage = { pixels, width: 600, height: 800, zoom: 1, originX: 0, originY: 0 };
    const reflowed = engine.reflow(image, DEFAULT_REFLOW_SETTINGS, SCREEN);
    expect(reflowed.height).toBe(0);
    expect(reflowed.positions.pieces).toEqual([]);
    expect(reflowed.positions.toOriginal({ x: 10, y: 10 })).toBeUndefined();
  });

  test("rejects an image whose size doesn't match its pixels", () => {
    const image: PageImage = { pixels: new Uint8Array(10), width: 600, height: 800, zoom: 1, originX: 0, originY: 0 };
    expect(() => engine.reflow(image, DEFAULT_REFLOW_SETTINGS, SCREEN)).toThrow();
  });
});

test("PdfFile reads the words in a page's text layer", () => {
  const { pdf, words } = createColoredWordsPdf(TWO_COLUMNS.lefts, TWO_COLUMNS.width);
  const file = new PdfFile(pdf);
  expect(file.pageWords(0).map((word) => word.text)).toEqual(words.map((word) => word.text));
  file.close();
});
