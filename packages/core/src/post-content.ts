/** Where a post's main content came from: the feed itself, or the page the post links to. */
export const CONTENT_SOURCES = ["feed", "site"] as const;

export type ContentSource = (typeof CONTENT_SOURCES)[number];

export const SAVED_CONTENT_STATUSES = ["ready", "failed"] as const;

export type SavedContentStatus = (typeof SAVED_CONTENT_STATUSES)[number];

/** What's saved about a post's main content. */
export interface SavedContent {
  status: SavedContentStatus;
  /** After a failure, only known if the reader chose it. */
  source: ContentSource | null;
  /** Zero when no text was found, as in a scan. Null after a failure. */
  wordCount: number | null;
  /** Why it failed. */
  problem: string | null;
}

export type PreparationStage = "downloading" | "preparing";

/** What's known about a post's main content right now. */
export interface ContentState extends Omit<SavedContent, "status"> {
  status: SavedContentStatus | PreparationStage | "pending";
}

export type ContentStatus = SavedContentStatus | "pending";
