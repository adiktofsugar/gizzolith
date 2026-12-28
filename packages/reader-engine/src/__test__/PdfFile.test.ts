import * as mupdf from "mupdf";
import { expect, test } from "vitest";
import { ColoredWordsPdf } from "../../test-support/ColoredWordsPdf.ts";
import { PdfFile } from "../PdfFile.ts";

const { pdf, words } = new ColoredWordsPdf([54, 318], 240, 6);

function lock(contents: Uint8Array): Uint8Array {
  const document = mupdf.Document.openDocument(contents, "application/pdf") as mupdf.PDFDocument;
  const saved = document.saveToBuffer("encrypt=aes-256,user-password=secret,owner-password=secret");
  return new Uint8Array(saved.asUint8Array());
}

test.each([
  ["isn't really a PDF", new TextEncoder().encode("%PDF-1.4 ..."), "damaged or incomplete"],
  ["was cut short", pdf.subarray(0, pdf.length / 2), "damaged or incomplete"],
  ["is locked", lock(pdf), "protected by a password"],
])("says why it can't open a file that %s", (_description, contents, reason) => {
  expect(() => new PdfFile(contents)).toThrow(reason);
});

test("reads the words in a page's text layer", () => {
  const file = new PdfFile(pdf);
  expect(file.pageWords(0).map((word) => word.text)).toEqual(words.map((word) => word.text));
  file.close();
});
