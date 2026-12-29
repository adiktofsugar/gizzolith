/** Where a post's main content came from: the feed itself, or the page the post links to. */
export const CONTENT_SOURCES = ["feed", "site"] as const;

export type ContentSource = (typeof CONTENT_SOURCES)[number];

export const SAVED_CONTENT_STATUSES = ["ready", "failed"] as const;

export type SavedContentStatus = (typeof SAVED_CONTENT_STATUSES)[number];
