import * as mupdf from "mupdf";
import { expect, test } from "vitest";
import { createColoredWordsPdf } from "../../test-support/colored-words-pdf.ts";
import { PdfFile } from "../pdf-file.ts";

const { pdf } = createColoredWordsPdf([54, 318], 240, 6);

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
