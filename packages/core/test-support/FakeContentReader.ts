import type { ContentReader } from "../src/ContentReader.ts";
import { htmlToText } from "../src/plain-text.ts";
import { findWords } from "../src/word-count.ts";

/** Takes HTML as already clean, and everything in a PDF after its signature as its text. */
export class FakeContentReader implements ContentReader {
  cleanFeedContent(html: string): string {
    return html;
  }

  extractArticle(html: string): string {
    return html;
  }

  listImages(html: string): string[] {
    return [...html.matchAll(/<img src="([^"]+)"/g)].map(([, url]) => url!);
  }

  showSavedImages(html: string): string {
    return html;
  }

  hasContent(html: string): boolean {
    return htmlToText(html) !== "" || html.includes("<img");
  }

  addsNothing(candidate: string, shown: string): boolean {
    const shownWords = new Set(findWords(htmlToText(shown)));
    return findWords(htmlToText(candidate)).every((word) => shownWords.has(word));
  }

  htmlToText(html: string): string {
    return htmlToText(html);
  }

  async pdfToText(contents: Uint8Array): Promise<string> {
    const text = new TextDecoder().decode(contents).replace("%PDF-", "");
    if (text === "damaged") throw new Error("The file is damaged or incomplete");
    return text;
  }
}
