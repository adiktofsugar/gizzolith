import { expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { FakeSnapshots } from "../../test-support/FakeSnapshots.ts";
import { InMemoryDatabase } from "../../test-support/InMemoryDatabase.ts";
import { Library } from "../Library.ts";
import { LIBRARY_MIGRATIONS } from "../migrations.ts";
import { Migrator } from "../Migrator.ts";

const LAST_VERSION_WITH_CATEGORIES = 3;
const LAST_VERSION_WITH_RESETS = 7;
const LAST_VERSION_WITHOUT_IMAGES = 8;
const LAST_VERSION_WITHOUT_PLACES = 9;

it("turns each level of a post's category into a tag, keeping its priority", async () => {
  const library = new InMemoryDatabase();
  const cache = new InMemoryDatabase();
  const oldMigrations = LIBRARY_MIGRATIONS.slice(0, LAST_VERSION_WITH_CATEGORIES);
  await new Migrator(library, cache, new FakeSnapshots(), oldMigrations).migrate();
  await library.batch([
    { sql: "INSERT INTO feed (id, url, title, added_at) VALUES (1, 'https://a.example', 'A', 0)" },
    {
      sql: `INSERT INTO post (id, feed_id, guid, title, first_seen_at, sort_at)
        VALUES (1, 1, 'a', 'A', 0, 0), (2, 1, 'b', 'B', 0, 0)`,
    },
    { sql: "INSERT INTO post_label VALUES (1, 'high', 'learn', 5), (2, 'low', 'keep-up/tech', 6)" },
  ]);

  await new Migrator(library, cache, new FakeSnapshots()).migrate();
  const tags = await library.query({ sql: "SELECT post_id, name FROM post_tag ORDER BY post_id, name" });
  expect(tags).toEqual([[1, "learn"], [2, "keep up"], [2, "tech"]]);
  const priorities = await library.query({ sql: "SELECT post_id, priority, prioritized_at FROM post_priority ORDER BY post_id" });
  expect(priorities).toEqual([[1, "high", 5], [2, "low", 6]]);
});

it("replaces inbox resets with the time a batch was last finished", async () => {
  const library = new InMemoryDatabase();
  const cache = new InMemoryDatabase();
  const oldMigrations = LIBRARY_MIGRATIONS.slice(0, LAST_VERSION_WITH_RESETS);
  await new Migrator(library, cache, new FakeSnapshots(), oldMigrations).migrate();
  await library.query({ sql: "INSERT INTO inbox_reset (reset_at) VALUES (5)" });

  await new Migrator(library, cache, new FakeSnapshots()).migrate();
  const tables = await library.query({ sql: "SELECT name FROM sqlite_schema WHERE name LIKE 'inbox_%'" });
  expect(tables).toEqual([["inbox_state"]]);
});

it("has images saved for posts that were ready before images were", async () => {
  const library = new InMemoryDatabase();
  const cache = new InMemoryDatabase();
  const oldMigrations = LIBRARY_MIGRATIONS.slice(0, LAST_VERSION_WITHOUT_IMAGES);
  await new Migrator(library, cache, new FakeSnapshots(), oldMigrations).migrate();
  await library.batch([
    { sql: "INSERT INTO feed (id, url, title, added_at) VALUES (1, 'https://a.example', 'A', 0)" },
    { sql: "INSERT INTO post (id, feed_id, guid, title, first_seen_at, sort_at) VALUES (1, 1, 'a', 'A', 0, 0)" },
    { sql: "INSERT INTO post_content (post_id, status, source) VALUES (1, 'ready', 'site')" },
  ]);

  await new Migrator(library, cache, new FakeSnapshots()).migrate();
  const unprepared = await new Library(library, new FakeClock()).listUnprepared(false);
  expect(unprepared).toMatchObject([{ id: 1, imageSource: "site" }]);
});

it("takes the furthest point for where a post was left before that was saved", async () => {
  const library = new InMemoryDatabase();
  const cache = new InMemoryDatabase();
  const oldMigrations = LIBRARY_MIGRATIONS.slice(0, LAST_VERSION_WITHOUT_PLACES);
  await new Migrator(library, cache, new FakeSnapshots(), oldMigrations).migrate();
  await library.batch([
    { sql: "INSERT INTO feed (id, url, title, added_at) VALUES (1, 'https://a.example', 'A', 0)" },
    { sql: "INSERT INTO post (id, feed_id, guid, title, first_seen_at, sort_at) VALUES (1, 1, 'a', 'A', 0, 0)" },
    { sql: "INSERT INTO post_progress (post_id, percent) VALUES (1, 60)" },
  ]);

  await new Migrator(library, cache, new FakeSnapshots()).migrate();
  const progress = await library.query({ sql: "SELECT percent, last_percent FROM post_progress" });
  expect(progress).toEqual([[60, 60]]);
});
