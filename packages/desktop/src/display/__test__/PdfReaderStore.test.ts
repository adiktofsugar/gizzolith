import { centerOf, PdfFile, ReflowEngine } from "@feed-reader/reader-engine";
import { beforeEach, expect, test, vi } from "vitest";
import { createColoredWordsPdf } from "../../../../reader-engine/test-support/colored-words-pdf.ts";
import { PdfReaderStore } from "../PdfReaderStore.ts";

const { pdf, words } = createColoredWordsPdf([54, 318], 240, 4);
const SCREEN = { width: 800, dpi: 160 };
const engine = await ReflowEngine.load();

let reader: PdfReaderStore;
beforeEach(() => {
  reader = new PdfReaderStore(engine, new PdfFile(pdf));
  reader.setScreen(SCREEN);
  return () => reader.close();
});

function drawnPages(): number[] {
  return [...reader.pages.keys()].sort();
}

test("finds the original of a word tapped on a later page", async () => {
  reader.showPage(2);
  await vi.waitFor(() => expect(drawnPages()).toEqual([2]));

  const word = words[200]!;
  const { positions } = reader.pages.get(2)!;
  const onReflowed = positions.toReflowed({ x: word.centerX, y: word.centerY })!;
  reader.openOriginal(2, onReflowed, 600);

  const original = reader.original!;
  expect(original).toMatchObject({ pageIndex: 2, text: word.text });
  expect(original.image.width).toBe(600);
  expect(Math.abs(centerOf(original.tapped).x - word.centerX)).toBeLessThan(1);
});

test("keeps only the shown pages, and remembers the shape of a hidden one", async () => {
  reader.showPage(0);
  reader.showPage(1);
  await vi.waitFor(() => expect(drawnPages()).toEqual([0, 1]));
  const page = reader.pages.get(0)!;

  reader.hidePage(0);
  expect(drawnPages()).toEqual([1]);
  expect(reader.pageShape(0)).toBe(page.height / page.width);
});

test("redraws only the shown pages after a settings change", async () => {
  reader.showPage(0);
  reader.showPage(1);
  await vi.waitFor(() => expect(drawnPages()).toEqual([0, 1]));
  const heightBefore = reader.pages.get(1)!.height;
  reader.hidePage(0);

  reader.changeSettings({ fontSize: 1.6 });
  expect(drawnPages()).toEqual([]);
  await vi.waitFor(() => expect(drawnPages()).toEqual([1]));
  expect(reader.pages.get(1)!.height).toBeGreaterThan(heightBefore);
});

test("shows the other pages when one can't be drawn", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(engine, "reflow").mockImplementationOnce(() => {
    throw new Error("Damaged");
  });
  reader.showPage(0);
  reader.showPage(1);
  await vi.waitFor(() => expect(drawnPages()).toEqual([1]));
  expect(reader.failedPages.has(0)).toBe(true);
});

test("tells a page lost to damage from one that's drawn", async () => {
  const { pdf: wholePdf } = createColoredWordsPdf([54], 240, 3);
  const cutShort = wholePdf.subarray(0, wholePdf.length / 2);
  const damaged = new PdfReaderStore(engine, new PdfFile(cutShort));
  damaged.setScreen(SCREEN);
  damaged.showPage(0);
  reader.showPage(0);
  await vi.waitFor(() => expect([damaged.pages.size, reader.pages.size]).toEqual([1, 1]));

  expect(damaged.isPageLost(0)).toBe(true);
  expect(reader.isPageLost(0)).toBe(false);
  damaged.close();
});
