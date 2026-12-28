import { InjectionToken } from "@needle-di/core";

/** Each entry upgrades the schema by one version. Never edit an entry that has shipped; append a new one. */
export type Migrations = string[][];

export const libraryMigrations: Migrations = [
  [
    `CREATE TABLE feed (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL UNIQUE,
      site_url TEXT,
      title TEXT NOT NULL,
      custom_title TEXT,
      etag TEXT,
      last_modified TEXT,
      last_fetched_at INTEGER,
      last_error TEXT,
      added_at INTEGER NOT NULL,
      removed_at INTEGER
    )`,
    `CREATE TABLE post (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feed_id INTEGER NOT NULL REFERENCES feed (id),
      guid TEXT NOT NULL,
      url TEXT,
      title TEXT NOT NULL,
      author TEXT,
      published_at INTEGER,
      first_seen_at INTEGER NOT NULL,
      sort_at INTEGER NOT NULL,
      UNIQUE (feed_id, guid)
    )`,
    `CREATE INDEX post_by_date ON post (sort_at DESC, id DESC)`,
    `CREATE INDEX post_by_feed_and_date ON post (feed_id, sort_at DESC, id DESC)`,
    `CREATE TABLE event (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES post (id),
      kind TEXT NOT NULL,
      occurred_at INTEGER NOT NULL
    )`,
    // Reading history can't be recreated, so a stray query must not be able to lose it.
    `CREATE TRIGGER event_no_delete BEFORE DELETE ON event
      BEGIN SELECT RAISE(ABORT, 'event is append-only'); END`,
    `CREATE TRIGGER event_no_update BEFORE UPDATE ON event
      BEGIN SELECT RAISE(ABORT, 'event is append-only'); END`,
  ],
];

export const cacheMigrations: Migrations = [
  [
    // Keyed by feed URL rather than library ids, which can point elsewhere after restoring a snapshot.
    `CREATE TABLE post_body (
      feed_url TEXT NOT NULL,
      guid TEXT NOT NULL,
      html TEXT NOT NULL,
      stored_at INTEGER NOT NULL,
      PRIMARY KEY (feed_url, guid)
    )`,
    `CREATE INDEX post_body_by_age ON post_body (stored_at)`,
  ],
];

export const LIBRARY_MIGRATIONS = new InjectionToken<Migrations>("LibraryMigrations", {
  factory: () => libraryMigrations,
});
export const CACHE_MIGRATIONS = new InjectionToken<Migrations>("CacheMigrations", {
  factory: () => cacheMigrations,
});
