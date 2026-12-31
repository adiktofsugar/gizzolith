import { index, integer, primaryKey, real, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { desc } from "drizzle-orm";
import { CONTENT_SOURCES, SAVED_CONTENT_STATUSES } from "./post-content.ts";
import { PRIORITIES } from "./priority.ts";

// Migrations create these tables, so a change here needs a new entry in migrations.ts.

export const feed = sqliteTable("feed", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  url: text("url").notNull().unique(),
  siteUrl: text("site_url"),
  title: text("title").notNull(),
  customTitle: text("custom_title"),
  etag: text("etag"),
  lastModified: text("last_modified"),
  lastFetchedAt: integer("last_fetched_at"),
  lastError: text("last_error"),
  addedAt: integer("added_at").notNull(),
  removedAt: integer("removed_at"),
});

export const post = sqliteTable(
  "post",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    feedId: integer("feed_id")
      .notNull()
      .references(() => feed.id),
    guid: text("guid").notNull(),
    url: text("url"),
    title: text("title").notNull(),
    author: text("author"),
    publishedAt: integer("published_at"),
    firstSeenAt: integer("first_seen_at").notNull(),
    sortAt: integer("sort_at").notNull(),
  },
  (table) => [
    unique().on(table.feedId, table.guid),
    index("post_by_date").on(desc(table.sortAt), desc(table.id)),
    index("post_by_feed_and_date").on(table.feedId, desc(table.sortAt), desc(table.id)),
  ],
);

export const event = sqliteTable(
  "event",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    postId: integer("post_id")
      .notNull()
      .references(() => post.id),
    kind: text("kind", { enum: ["opened"] }).notNull(),
    occurredAt: integer("occurred_at").notNull(),
  },
  (table) => [index("event_by_post").on(table.postId, table.occurredAt)],
);

export const postPriority = sqliteTable("post_priority", {
  postId: integer("post_id")
    .primaryKey()
    .references(() => post.id),
  priority: text("priority", { enum: PRIORITIES }).notNull(),
  prioritizedAt: integer("prioritized_at").notNull(),
});

/** At most one row, which is missing until a batch has been prioritized. */
export const inboxState = sqliteTable("inbox_state", {
  id: integer("id").primaryKey(),
  /** When the last batch was finished. */
  lastPrioritizedAt: integer("last_prioritized_at").notNull(),
});

/** Posts put away for good. Opening a post doesn't add it here. */
export const postDone = sqliteTable("post_done", {
  postId: integer("post_id")
    .primaryKey()
    .references(() => post.id),
  doneAt: integer("done_at").notNull(),
});

export const postTag = sqliteTable(
  "post_tag",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => post.id),
    name: text("name").notNull(),
  },
  (table) => [primaryKey({ columns: [table.postId, table.name] }), index("post_tag_by_name").on(table.name)],
);

export const postProgress = sqliteTable("post_progress", {
  postId: integer("post_id")
    .primaryKey()
    .references(() => post.id),
  /** The furthest anyone has read, out of 100. */
  percent: integer("percent").notNull(),
  /** Where the post was left, out of 100. Not rounded, since 1% of a long PDF can be several pages. */
  lastPercent: real("last_percent").notNull().default(0),
});

/** What a post's main content turned out to be. The content itself is in the cache. */
export const postContent = sqliteTable("post_content", {
  postId: integer("post_id")
    .primaryKey()
    .references(() => post.id),
  status: text("status", { enum: SAVED_CONTENT_STATUSES }).notNull(),
  source: text("source", { enum: CONTENT_SOURCES }),
  /** Whether the reader picked the source, which then isn't ours to change. */
  isChosen: integer("is_chosen", { mode: "boolean" }).notNull().default(false),
  wordCount: integer("word_count"),
  problem: text("problem"),
  /** Failures in a row that trying again is unlikely to fix. */
  failures: integer("failures").notNull().default(0),
  /** The feed's version has been edited since. */
  isOutdated: integer("is_outdated", { mode: "boolean" }).notNull().default(false),
  /** Whether saving its images was tried, even if some couldn't be. */
  hasImages: integer("has_images", { mode: "boolean" }).notNull().default(false),
});
