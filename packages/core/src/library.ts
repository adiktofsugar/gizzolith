import { inject, injectable } from "@needle-di/core";
import type { ParsedFeed, ParsedPost } from "./feed-document.ts";
import type { FeedSubscription } from "./opml.ts";
import { CLOCK, LIBRARY_DATABASE, type SqlStatement, type SqlValue } from "./platform.ts";

export interface Feed {
  id: number;
  url: string;
  siteUrl: string | null;
  /** The custom name if there is one, otherwise the feed's own title. */
  title: string;
  etag: string | null;
  lastModified: string | null;
  lastFetchedAt: number | null;
  lastError: string | null;
  removedAt: number | null;
}

export interface Post {
  id: number;
  feedId: number;
  feedTitle: string;
  url: string | null;
  title: string;
  author: string | null;
  date: number;
}

/** A post along with what identifies its body in the cache. */
export interface PostDetails extends Post {
  guid: string;
  feedUrl: string;
}

export interface PostFilter {
  text?: string;
  feedId?: number;
}

export interface FeedValidators {
  etag: string | null;
  lastModified: string | null;
}

const FEED_COLUMNS = `
  id, url, site_url AS siteUrl, COALESCE(custom_title, title) AS title, etag,
  last_modified AS lastModified, last_fetched_at AS lastFetchedAt, last_error AS lastError,
  removed_at AS removedAt`;

const POST_COLUMNS = `
  post.id, post.feed_id AS feedId, COALESCE(feed.custom_title, feed.title) AS feedTitle,
  post.url, post.title, post.author, post.sort_at AS date`;

function toLikePattern(word: string): string {
  const escaped = word.replace(/[\\%_]/g, "\\$&");
  return `%${escaped}%`;
}

@injectable()
export class Library {
  constructor(
    private readonly database = inject(LIBRARY_DATABASE),
    private readonly clock = inject(CLOCK),
  ) {}

  /** Includes removed feeds, so callers can offer to restore them. */
  async listFeeds(): Promise<Feed[]> {
    return this.database.query<Feed>(`SELECT ${FEED_COLUMNS} FROM feed ORDER BY title COLLATE NOCASE, id`);
  }

  /** Adding a feed that was removed brings it back, along with its posts and custom name. */
  async subscribe(subscription: FeedSubscription): Promise<Feed> {
    const rows = await this.database.query<Feed>(
      `INSERT INTO feed (url, site_url, title, added_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (url) DO UPDATE SET removed_at = NULL
        RETURNING ${FEED_COLUMNS}`,
      [subscription.url, subscription.siteUrl, subscription.title ?? subscription.url, this.clock.now()],
    );
    return rows[0]!;
  }

  async renameFeed(feedId: number, customTitle: string | null): Promise<void> {
    await this.write("UPDATE feed SET custom_title = ? WHERE id = ?", [customTitle, feedId]);
  }

  async removeFeed(feedId: number): Promise<void> {
    await this.write("UPDATE feed SET removed_at = ? WHERE id = ?", [this.clock.now(), feedId]);
  }

  async restoreFeed(feedId: number): Promise<void> {
    await this.write("UPDATE feed SET removed_at = NULL WHERE id = ?", [feedId]);
  }

  async saveFetchedFeed(feedId: number, parsed: ParsedFeed, validators: FeedValidators): Promise<void> {
    const now = this.clock.now();
    const updateFeed: SqlStatement = {
      sql: `UPDATE feed SET title = COALESCE(?, title), site_url = COALESCE(?, site_url), etag = ?,
        last_modified = ?, last_fetched_at = ?, last_error = NULL WHERE id = ?`,
      params: [parsed.title, parsed.siteUrl, validators.etag, validators.lastModified, now, feedId],
    };
    const upsertPosts = parsed.posts.map((post) => this.upsertPost(feedId, post, now));
    await this.database.writeBatch([updateFeed, ...upsertPosts]);
  }

  async saveUnchangedFetch(feedId: number): Promise<void> {
    await this.write("UPDATE feed SET last_fetched_at = ?, last_error = NULL WHERE id = ?", [
      this.clock.now(),
      feedId,
    ]);
  }

  async saveFetchError(feedId: number, message: string): Promise<void> {
    await this.write("UPDATE feed SET last_error = ? WHERE id = ?", [message, feedId]);
  }

  async listPosts(filter: PostFilter, limit: number): Promise<Post[]> {
    const conditions = ["feed.removed_at IS NULL"];
    const params: SqlValue[] = [];

    if (filter.feedId !== undefined) {
      conditions.push("post.feed_id = ?");
      params.push(filter.feedId);
    }

    const words = (filter.text ?? "").split(/\s+/).filter(Boolean);
    for (const word of words) {
      conditions.push(
        `(post.title || ' ' || COALESCE(post.author, '') || ' ' || COALESCE(feed.custom_title, feed.title))
          LIKE ? ESCAPE '\\'`,
      );
      params.push(toLikePattern(word));
    }

    return this.database.query<Post>(
      `SELECT ${POST_COLUMNS}
        FROM post JOIN feed ON feed.id = post.feed_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY post.sort_at DESC, post.id DESC
        LIMIT ?`,
      [...params, limit],
    );
  }

  /** Includes posts of removed feeds, so a saved link keeps working. */
  async findPost(feedId: number, postId: number): Promise<PostDetails | null> {
    const rows = await this.database.query<PostDetails>(
      `SELECT ${POST_COLUMNS}, post.guid, feed.url AS feedUrl
        FROM post JOIN feed ON feed.id = post.feed_id
        WHERE post.id = ? AND post.feed_id = ?`,
      [postId, feedId],
    );
    return rows[0] ?? null;
  }

  async recordOpened(postId: number): Promise<void> {
    await this.write("INSERT INTO event (post_id, kind, occurred_at) VALUES (?, 'opened', ?)", [
      postId,
      this.clock.now(),
    ]);
  }

  private async write(sql: string, params: SqlValue[]): Promise<void> {
    await this.database.writeBatch([{ sql, params }]);
  }

  private upsertPost(feedId: number, post: ParsedPost, now: number): SqlStatement {
    // A post dated in the future would otherwise sit at the top of the list until that day.
    const sortAt = Math.min(post.publishedAt ?? now, now);
    return {
      // sort_at keeps its first value, so editing an old post doesn't move it.
      sql: `INSERT INTO post (feed_id, guid, url, title, author, published_at, first_seen_at, sort_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (feed_id, guid) DO UPDATE SET url = excluded.url, title = excluded.title,
          author = excluded.author, published_at = excluded.published_at`,
      params: [feedId, post.guid, post.url, post.title, post.author, post.publishedAt, now, sortAt],
    };
  }
}
