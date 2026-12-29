/** Reads HTML and PDFs. Supplied by the app that hosts core, since it takes a DOM and a PDF engine. */
export abstract class ContentReader {
  /** Makes HTML from a feed safe to show. */
  abstract cleanFeedContent(html: string, baseUrl: string): string;
  /** Picks the article out of a whole web page, safe to show. Empty if there isn't one. */
  abstract extractArticle(html: string, pageUrl: string): string;
  /** Whether there's any text or media. */
  abstract hasContent(html: string): boolean;
  /** Whether someone who has read `shown` would find nothing new in `candidate`. */
  abstract addsNothing(candidate: string, shown: string): boolean;
  abstract htmlToText(html: string): string;
  /** Throws an error that can be shown to the reader when the PDF can't be used. */
  abstract pdfToText(contents: Uint8Array): Promise<string>;
}
