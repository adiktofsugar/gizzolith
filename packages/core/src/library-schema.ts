import { index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { desc } from "drizzle-orm";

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

export const event = sqliteTable("event", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("post_id")
    .notNull()
    .references(() => post.id),
  kind: text("kind", { enum: ["opened"] }).notNull(),
  occurredAt: integer("occurred_at").notNull(),
});
