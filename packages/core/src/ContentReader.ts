/** Reads HTML. Supplied by the app that hosts core, since it takes a DOM. */
export abstract class ContentReader {
  /** Makes HTML from a feed safe to show. */
  abstract cleanFeedContent(html: string, baseUrl: string): string;
  /** Picks the article out of a whole web page, safe to show. Empty if there isn't one. */
  abstract extractArticle(html: string, pageUrl: string): string;
  /** The web addresses of images in HTML that's already clean, including the still images of videos. */
  abstract listImages(html: string): string[];
  /**
   * Finishes HTML that's already clean for showing: images in `addresses` load from there instead of from the web, and
   * nothing else contacts a site until it's played.
   */
  abstract showSavedImages(html: string, addresses: Map<string, string>): string;
  /** Whether there's any text or media. */
  abstract hasContent(html: string): boolean;
  /** Whether someone who has read `shown` would find nothing new in `candidate`. */
  abstract addsNothing(candidate: string, shown: string): boolean;
  abstract htmlToText(html: string): string;
}
