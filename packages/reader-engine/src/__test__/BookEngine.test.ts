import { strToU8, zipSync } from "fflate";
import * as mupdf from "mupdf";
import { afterEach, beforeAll, expect, test } from "vitest";
import { type Book, BookEngine, type BookLayout, type BookPage } from "../BookEngine.ts";

const LAYOUT: BookLayout = { width: 600, height: 800, dpi: 96, fontSize: 20, margin: 30, lineSpacing: 100 };
const PARAGRAPH = `<p>${"The quick brown fox jumps over the extraordinarily lazy dog. ".repeat(12)}</p>`;

let engine: BookEngine;
let book: Book;

beforeAll(async () => {
  engine = await BookEngine.load();
});
afterEach(() => book.close());

function open(body: string, files: Record<string, Uint8Array> = {}): void {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`;
  book = engine.open(zipSync({ "index.html": strToU8(html), ...files }));
  book.setLayout(LAYOUT);
}

function countPixels(page: BookPage, matches: (red: number, green: number, blue: number) => boolean): number {
  let count = 0;
  for (let start = 0; start < page.pixels.length; start += 4) {
    const [red, green, blue] = page.pixels.subarray(start, start + 3);
    if (matches(red!, green!, blue!)) count += 1;
  }
  return count;
}

const isRed = (red: number, green: number, blue: number) => red > 200 && green < 60 && blue < 60;
const isDark = (red: number, green: number, blue: number) => red + green + blue < 200;

function redPng(size: number): Uint8Array {
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, size, size], false);
  const pixels = pixmap.getPixels();
  for (let index = 0; index < pixels.length; index++) pixels[index] = index % 3 === 0 ? 255 : 0;
  return pixmap.asPNG().slice();
}

test("draws text", () => {
  open(PARAGRAPH);
  expect(countPixels(book.draw(), isDark)).toBeGreaterThan(1000);
});

test("draws code in a monospaced font", () => {
  const inkRight = (html: string): number => {
    open(html);
    const { pixels, width } = book.draw();
    let right = 0;
    for (let start = 0; start < pixels.length; start += 4) {
      if (pixels[start]! < 128) right = Math.max(right, (start / 4) % width);
    }
    return right;
  };
  const narrow = inkRight(`<pre>${"i".repeat(20)}|</pre>`);
  book.close();
  const wide = inkRight(`<pre>${"m".repeat(20)}|</pre>`);
  expect(Math.abs(narrow - wide)).toBeLessThanOrEqual(1);
});

test("draws PNG and SVG images from the archive", () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50" fill="red"/></svg>`;
  open(`<img src="a.png"><p>Between</p><img src="b.svg">`, { "a.png": redPng(50), "b.svg": strToU8(svg) });
  const drawn = countPixels(book.draw(), isRed);
  expect(drawn).toBeGreaterThan(4700);
  expect(drawn).toBeLessThan(5300);
});

test("larger text takes more pages, and keeps the reader's place", () => {
  open(`${PARAGRAPH.repeat(10)}<div style="background: #f00">${PARAGRAPH}</div>${PARAGRAPH.repeat(10)}`);
  const pagesBefore = book.pageCount;
  const isMarkedPage = () => countPixels(book.draw(), isRed) > 0;
  while (!isMarkedPage()) book.goToPage(book.pageIndex + 1);
  book.goToPage(book.pageIndex + 1);
  const pageBefore = book.pageIndex;

  book.setLayout({ ...LAYOUT, fontSize: 30 });
  expect(book.pageCount).toBeGreaterThan(pagesBefore);
  expect(book.pageIndex).toBeGreaterThan(pageBefore);
  expect(book.pageIndex).toBeLessThan(book.pageCount - 1);
});

test("finds the link at a point, and follows one within the document", () => {
  open(`<p><a href="https://example.com/x">${"link ".repeat(30)}</a></p>
    <p><a href="#fn:1">${"note ".repeat(30)}</a></p>${PARAGRAPH.repeat(10)}<p id="fn:1">The note</p>`);
  const found = new Set<string | null>();
  for (let y = LAYOUT.margin; y < 300; y += 10) found.add(book.linkAt({ x: 200, y }));
  expect(found).toContain("https://example.com/x");
  expect(found).toContain("#fn:1");

  expect(book.pageIndex).toBe(0);
  book.followLink("#fn:1");
  expect(book.pageIndex).toBe(book.pageCount - 1);
});
