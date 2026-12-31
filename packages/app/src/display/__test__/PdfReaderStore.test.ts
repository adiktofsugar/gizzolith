import type { Mention, PdfReferences } from "@feed-reader/pdf-references";
import { centerOf, PdfFile, ReflowEngine } from "@feed-reader/reader-engine";
import { beforeEach, expect, test, vi } from "vitest";
import { ColoredWordsPdf } from "../../../../reader-engine/test-support/ColoredWordsPdf.ts";
import { footnotePdf } from "../../../../reader-engine/test-support/FootnotePdf.ts";
import { PdfReaderStore, type ReferenceFinder } from "../PdfReaderStore.ts";

const { pdf, words } = new ColoredWordsPdf([54, 318], 240, 4);
const SCREEN = { width: 800, dpi: 160 };
const engine = await ReflowEngine.load();
const NO_REFERENCES: PdfReferences = { mentions: [], webLinks: [] };

function finding(references: PdfReferences | Promise<PdfReferences>): ReferenceFinder {
  return { find: async () => references, cancel: () => {} };
}

let reader: PdfReaderStore;
beforeEach(() => {
  reader = new PdfReaderStore(engine, new PdfFile(pdf), finding(NO_REFERENCES));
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

const FOOTNOTE_PDF = footnotePdf([
  {
    pieces: [
      { text: "A claim.", x: 72, y: 100 },
      { text: "1", x: 120, y: 96, size: 6 },
      { text: "A source [2].", x: 72, y: 130 },
      { text: "1", x: 72, y: 697, size: 6 },
      { text: "The note.", x: 78, y: 700, size: 8 },
    ],
  },
]);
const CITATION: Mention = {
  kind: "citation",
  text: "[2]",
  marks: [{ pageIndex: 0, boxes: [{ x: 126, y: 122, width: 18, height: 10 }], targetIndex: 0 }],
  targets: [{ label: "2", text: "A book.", links: [], pageIndex: 0, box: { x: 72, y: 300, width: 50, height: 10 } }],
};

function openAnnotated(finder: ReferenceFinder): PdfReaderStore {
  const annotated = new PdfReaderStore(engine, new PdfFile(FOOTNOTE_PDF), finder);
  annotated.setScreen(SCREEN);
  annotated.showPage(0);
  return annotated;
}

function markTexts(store: PdfReaderStore): string[] {
  return store.marksOn(0).map(({ mention }) => mention.text);
}

test("places footnotes on the reflowed page, and opens the original note", async () => {
  const annotated = openAnnotated(finding(NO_REFERENCES));
  await vi.waitFor(() => expect(annotated.marksOn(0)[0]?.boxes).toHaveLength(1));

  const { mention, boxes } = annotated.marksOn(0)[0]!;
  expect(mention.targets[0]!.text).toBe("The note.");
  const original = annotated.pages.get(0)!.positions.toOriginal(centerOf(boxes[0]!))!;
  expect(Math.abs(original.x - centerOf(mention.marks[0]!.boxes[0]!).x)).toBeLessThan(1);

  annotated.openOriginalTarget(mention.targets[0]!, "Footnote 1", 600);
  expect(annotated.original).toMatchObject({ description: "Footnote 1", highlight: mention.targets[0]!.box });
  annotated.close();
});

test("adds references to a page that's already shown, without repeating a footnote", async () => {
  const { promise, resolve } = Promise.withResolvers<PdfReferences>();
  const annotated = openAnnotated(finding(promise));
  await vi.waitFor(() => expect(markTexts(annotated)).toEqual(["1"]));

  const footnote = annotated.marksOn(0)[0]!.mention;
  resolve({ mentions: [CITATION, structuredClone(footnote)], webLinks: [] });
  await vi.waitFor(() => expect(markTexts(annotated)).toEqual(["[2]", "1"]));
  annotated.close();
});

test("keeps the footnotes it found itself when the search for references fails", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const annotated = openAnnotated(finding(Promise.reject(new Error("Out of memory"))));
  await vi.waitFor(() => expect(markTexts(annotated)).toEqual(["1"]));
  expect(logged).toHaveBeenCalledWith("Could not find the PDF's references", expect.any(Error));
  annotated.close();
});

test("cancels the search when closed, and ignores what it finds after that", async () => {
  const { promise, resolve } = Promise.withResolvers<PdfReferences>();
  const finder = { find: () => promise, cancel: vi.fn() };
  const annotated = openAnnotated(finder);
  annotated.close();
  expect(finder.cancel).toHaveBeenCalled();

  resolve({ mentions: [CITATION], webLinks: [] });
  await promise;
  expect(annotated.marksOn(0)).toEqual([]);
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
  const damaged = new PdfReaderStore(engine, new PdfFile(cutShort), finding(NO_REFERENCES));
  damaged.setScreen(SCREEN);
  damaged.showPage(0);
  reader.showPage(0);
  await vi.waitFor(() => expect([damaged.pages.size, reader.pages.size]).toEqual([1, 1]));

  expect(damaged.isPageLost(0)).toBe(true);
  expect(reader.isPageLost(0)).toBe(false);
  damaged.close();
});
