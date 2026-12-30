import type { ContentReader } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { ArticleCleaner } from "./ArticleCleaner.ts";

@injectable()
export class BrowserContentReader implements ContentReader {
  constructor(private readonly cleaner = inject(ArticleCleaner)) {}

  cleanFeedContent(html: string, baseUrl: string): string {
    return this.cleaner.cleanFeedContent(html, baseUrl);
  }

  extractArticle(html: string, pageUrl: string): string {
    return this.cleaner.extractArticle(html, pageUrl);
  }

  listImages(html: string): string[] {
    return this.cleaner.listImages(html);
  }

  showSavedImages(html: string, addresses: Map<string, string>): string {
    return this.cleaner.showSavedImages(html, addresses);
  }

  hasContent(html: string): boolean {
    return this.cleaner.hasContent(html);
  }

  addsNothing(candidate: string, shown: string): boolean {
    return this.cleaner.addsNothing(candidate, shown);
  }

  htmlToText(html: string): string {
    return this.cleaner.toText(html);
  }

  async pdfToText(contents: Uint8Array): Promise<string> {
    // MuPDF is a 10 MB download that most posts don't need.
    const { readPdfText } = await import("./pdf-text.ts");
    return readPdfText(contents);
  }
}
