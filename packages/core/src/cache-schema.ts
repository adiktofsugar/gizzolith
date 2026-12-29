import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { CONTENT_FILE_NAMES } from "./ContentFiles.ts";

// Migrations create these tables, so a change here needs a new entry in migrations.ts.

/** Where feed content was kept before it was saved as files. */
export const postBody = sqliteTable(
  "post_body",
  {
    feedUrl: text("feed_url").notNull(),
    guid: text("guid").notNull(),
    html: text("html").notNull(),
    storedAt: integer("stored_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.feedUrl, table.guid] }),
    index("post_body_by_age").on(table.storedAt),
  ],
);

/** Every file saved with a post's content. */
export const contentFile = sqliteTable(
  "content_file",
  {
    feedUrl: text("feed_url").notNull(),
    guid: text("guid").notNull(),
    name: text("name", { enum: CONTENT_FILE_NAMES }).notNull(),
    /** In bytes. */
    size: integer("size").notNull(),
    /** When the post was last opened, or when the file was saved if it hasn't been since. */
    usedAt: integer("used_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.feedUrl, table.guid, table.name] })],
);

/** The words of each post's main content, whatever format that's in. */
export const contentText = sqliteTable(
  "content_text",
  {
    feedUrl: text("feed_url").notNull(),
    guid: text("guid").notNull(),
    text: text("text").notNull(),
  },
  (table) => [primaryKey({ columns: [table.feedUrl, table.guid] })],
);
