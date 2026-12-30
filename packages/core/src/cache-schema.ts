import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { ContentFileName } from "./ContentFiles.ts";

// Migrations create these tables, so a change here needs a new entry in migrations.ts.

/** Every file saved with a post's content. */
export const contentFile = sqliteTable(
  "content_file",
  {
    feedUrl: text("feed_url").notNull(),
    guid: text("guid").notNull(),
    name: text("name").$type<ContentFileName>().notNull(),
    /** In bytes. */
    size: integer("size").notNull(),
    /** When the post was last opened, or the post's own date if it hasn't been. */
    usedAt: integer("used_at").notNull(),
    /** Only known for images. */
    mediaType: text("media_type"),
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
