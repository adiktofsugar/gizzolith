import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Migrations create this table, so a change here needs a new entry in migrations.ts.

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
