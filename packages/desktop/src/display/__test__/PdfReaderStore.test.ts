import { centerOf, PdfFile, ReflowEngine } from "@feed-reader/reader-engine";
import { beforeEach, expect, test, vi } from "vitest";
import { ColoredWordsPdf } from "../../../../reader-engine/test-support/ColoredWordsPdf.ts";
import { footnotePdf } from "../../../../reader-engine/test-support/FootnotePdf.ts";
import { PdfReaderStore } from "../PdfReaderStore.ts";

const { pdf, words } = new ColoredWordsPdf([54, 318], 240, 4);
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
  expect(original).toMatchObject({ pageIndex: 2, description: word.text });
  expect(original.image.width).toBe(600);
  expect(Math.abs(centerOf(original.highlight).x - word.centerX)).toBeLessThan(1);
});

test("places footnotes on the reflowed page, and opens the original note", async () => {
  const pieces = [
    { text: "A claim.", x: 72, y: 100 },
    { text: "1", x: 120, y: 96, size: 6 },
    { text: "1", x: 72, y: 697, size: 6 },
    { text: "The note.", x: 78, y: 700, size: 8 },
  ];
  const annotated = new PdfReaderStore(engine, new PdfFile(footnotePdf([{ pieces }])));
  annotated.setScreen(SCREEN);
  annotated.showPage(0);
  expect(annotated.footnotesOn(0)).toEqual([]);
  await vi.waitFor(() => expect(annotated.footnotesOn(0)).toHaveLength(1));

  const [{ footnote, box }] = annotated.footnotesOn(0) as [ReturnType<typeof annotated.footnotesOn>[number]];
  expect(footnote.note.text).toBe("The note.");
  const original = annotated.pages.get(0)!.positions.toOriginal(centerOf(box))!;
  expect(Math.abs(original.x - centerOf(footnote.markerBox).x)).toBeLessThan(1);

  annotated.openOriginalNote(footnote.marker, footnote.note, 600);
  expect(annotated.original).toMatchObject({ description: "Footnote 1", highlight: footnote.note.box });
  annotated.close();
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
  const { pdf: wholePdf } = new ColoredWordsPdf([54], 240, 3);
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
