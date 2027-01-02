import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { expect, it } from "vitest";
import type { InMemoryDatabase } from "../../test-support/InMemoryDatabase.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import * as cacheSchema from "../cache-schema.ts";
import * as librarySchema from "../library-schema.ts";

const { library, cache } = await MigratedDatabases.create();

function describeSchema(table: SQLiteTable) {
  const { columns, indexes } = getTableConfig(table);
  return {
    columns: columns.map((column) => [column.name, column.getSQLType().toUpperCase(), column.notNull && !column.primary]),
    indexes: indexes.map((index) => index.config.name).sort(),
  };
}

async function describeMigrated(database: InMemoryDatabase, name: string) {
  const columns = await database.query({
    sql: `SELECT name, type, "notnull" FROM pragma_table_info(?) ORDER BY cid`,
    params: [name],
  });
  const indexes = await database.query({
    sql: "SELECT name FROM sqlite_schema WHERE type = 'index' AND sql IS NOT NULL AND tbl_name = ? ORDER BY name",
    params: [name],
  });
  return {
    columns: columns.map(([columnName, type, notNull]) => [columnName, type, notNull === 1]),
    indexes: indexes.map(([indexName]) => indexName),
  };
}

it.each([
  ["feed", library, librarySchema.feed],
  ["post", library, librarySchema.post],
  ["event", library, librarySchema.event],
  ["post_priority", library, librarySchema.postPriority],
  ["inbox_state", library, librarySchema.inboxState],
  ["post_done", library, librarySchema.postDone],
  ["saved_list", library, librarySchema.savedList],
  ["saved_post", library, librarySchema.savedPost],
  ["post_progress", library, librarySchema.postProgress],
  ["post_content", library, librarySchema.postContent],
  ["content_file", cache, cacheSchema.contentFile],
  ["content_text", cache, cacheSchema.contentText],
])("describes the %s table as migrations create it", async (name, database, table) => {
  expect(describeSchema(table)).toEqual(await describeMigrated(database, name));
});
