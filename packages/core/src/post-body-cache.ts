import { inject, injectable, InjectionToken } from "@needle-di/core";
import type { ParsedPost } from "./feed-document.ts";
import { CACHE_DATABASE, CLOCK } from "./platform.ts";

const DEFAULT_LIMIT_CHARACTERS = 200_000_000;

export const POST_BODY_CACHE_LIMIT = new InjectionToken<number>("PostBodyCacheLimit", {
  factory: () => DEFAULT_LIMIT_CHARACTERS,
});

@injectable()
export class PostBodyCache {
  constructor(
    private readonly database = inject(CACHE_DATABASE),
    private readonly clock = inject(CLOCK),
    private readonly limitCharacters = inject(POST_BODY_CACHE_LIMIT),
  ) {}

  async store(feedUrl: string, posts: ParsedPost[]): Promise<void> {
    const postsWithBodies = posts.filter((post) => post.html !== null);
    if (postsWithBodies.length === 0) return;

    const now = this.clock.now();
    const statements = postsWithBodies.map((post) => ({
      sql: `INSERT INTO post_body (feed_url, guid, html, stored_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (feed_url, guid) DO UPDATE SET html = excluded.html, stored_at = excluded.stored_at`,
      params: [feedUrl, post.guid, post.html, now],
    }));
    await this.database.writeBatch(statements);
  }

  async find(feedUrl: string, guid: string): Promise<string | null> {
    const rows = await this.database.query<{ html: string }>(
      "SELECT html FROM post_body WHERE feed_url = ? AND guid = ?",
      [feedUrl, guid],
    );
    return rows[0]?.html ?? null;
  }

  /** Drops the oldest bodies until the rest fit within the limit. */
  async evictOldest(): Promise<void> {
    await this.database.writeBatch([
      {
        sql: `DELETE FROM post_body WHERE rowid IN (
          SELECT rowid FROM (
            SELECT rowid, SUM(LENGTH(html)) OVER (ORDER BY stored_at DESC, rowid DESC) AS newer_total
            FROM post_body
          ) WHERE newer_total > ?
        )`,
        params: [this.limitCharacters],
      },
    ]);
  }
}
