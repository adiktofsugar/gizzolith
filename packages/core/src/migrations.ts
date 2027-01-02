/** Each entry upgrades the schema by one version. Never edit an entry that has shipped; append a new one. */
export type Migrations = string[][];

export const LIBRARY_MIGRATIONS: Migrations = [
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
  [
    `CREATE TABLE post_label (
      post_id INTEGER PRIMARY KEY REFERENCES post (id),
      excitement TEXT NOT NULL,
      category TEXT NOT NULL,
      labeled_at INTEGER NOT NULL
    )`,
    `CREATE INDEX event_by_post ON event (post_id, occurred_at)`,
  ],
  [
    `CREATE TABLE post_done (
      post_id INTEGER PRIMARY KEY REFERENCES post (id),
      done_at INTEGER NOT NULL
    )`,
  ],
  [
    `CREATE TABLE post_tag (
      post_id INTEGER NOT NULL REFERENCES post (id),
      name TEXT NOT NULL,
      PRIMARY KEY (post_id, name)
    )`,
    `CREATE INDEX post_tag_by_name ON post_tag (name)`,
    // Each level of a category like "keep-up/tech" becomes a tag.
    `INSERT INTO post_tag (post_id, name)
      SELECT post_id, replace(level.value, '-', ' ')
      FROM post_label, json_each('["' || replace(category, '/', '","') || '"]') AS level`,
    `ALTER TABLE post_label DROP COLUMN category`,
    `CREATE TABLE post_progress (
      post_id INTEGER PRIMARY KEY REFERENCES post (id),
      percent INTEGER NOT NULL
    )`,
  ],
  [
    `CREATE TABLE post_content (
      post_id INTEGER PRIMARY KEY REFERENCES post (id),
      status TEXT NOT NULL,
      source TEXT,
      is_chosen INTEGER NOT NULL DEFAULT 0,
      word_count INTEGER,
      problem TEXT,
      failures INTEGER NOT NULL DEFAULT 0,
      is_outdated INTEGER NOT NULL DEFAULT 0
    )`,
  ],
  [
    `ALTER TABLE post_label RENAME TO post_priority`,
    `ALTER TABLE post_priority RENAME COLUMN excitement TO priority`,
    `ALTER TABLE post_priority RENAME COLUMN labeled_at TO prioritized_at`,
  ],
  [
    `CREATE TABLE inbox_reset (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reset_at INTEGER NOT NULL
    )`,
  ],
  [
    `DROP TABLE inbox_reset`,
    `CREATE TABLE inbox_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      last_prioritized_at INTEGER NOT NULL
    )`,
  ],
  [`ALTER TABLE post_content ADD COLUMN has_images INTEGER NOT NULL DEFAULT 0`],
  [
    `ALTER TABLE post_progress ADD COLUMN last_percent REAL NOT NULL DEFAULT 0`,
    // The furthest point is the best guess at where reading stopped.
    `UPDATE post_progress SET last_percent = percent`,
  ],
  [
    `DROP TABLE post_tag`,
    `CREATE TABLE saved_list (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE
    )`,
    `INSERT INTO saved_list (name) VALUES ('Favorites')`,
    `CREATE TABLE saved_post (
      list_id INTEGER NOT NULL REFERENCES saved_list (id),
      post_id INTEGER NOT NULL REFERENCES post (id),
      note TEXT,
      saved_at INTEGER NOT NULL,
      PRIMARY KEY (list_id, post_id)
    )`,
    `CREATE INDEX saved_post_by_post ON saved_post (post_id)`,
  ],
];

export const CACHE_MIGRATIONS: Migrations = [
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
  [
    `CREATE TABLE content_file (
      feed_url TEXT NOT NULL,
      guid TEXT NOT NULL,
      name TEXT NOT NULL,
      size INTEGER NOT NULL,
      used_at INTEGER NOT NULL,
      PRIMARY KEY (feed_url, guid, name)
    )`,
    `CREATE TABLE content_text (
      feed_url TEXT NOT NULL,
      guid TEXT NOT NULL,
      text TEXT NOT NULL,
      PRIMARY KEY (feed_url, guid)
    )`,
  ],
  [`DROP TABLE post_body`, `ALTER TABLE content_file ADD COLUMN media_type TEXT`],
];
