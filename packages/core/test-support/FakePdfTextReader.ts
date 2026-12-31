import type { PdfTextReader } from "../src/PdfTextReader.ts";

/** Takes everything in a PDF after its signature as its text. */
export class FakePdfTextReader implements PdfTextReader {
  async read(contents: Uint8Array): Promise<string> {
    const text = new TextDecoder().decode(contents).replace("%PDF-", "");
    if (text === "damaged") throw new Error("The file is damaged or incomplete");
    return text;
  }
}
