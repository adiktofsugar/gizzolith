import { injectable } from "@needle-di/core";

@injectable()
export class PdfTextReader {
  /** Throws an error that can be shown to the reader when the PDF can't be used. */
  async read(contents: Uint8Array): Promise<string> {
    // MuPDF is a 10 MB download that most posts don't need.
    const { readPdfText } = await import("./pdf-text.ts");
    return readPdfText(contents);
  }
}
