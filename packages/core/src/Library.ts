import { inject, injectable } from "@needle-di/core";
import { and, desc, eq, isNull, type SQL, sql } from "drizzle-orm";
import { Clock } from "./Clock.ts";
import { LibraryDatabase } from "./Database.ts";
import type { ParsedFeed, ParsedPost } from "./FeedParser.ts";
import { event, feed, post } from "./library-schema.ts";
import type { FeedSubscription } from "./opml.ts";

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

/** What a feed is called: the custom name if there is one, otherwise its own title. */
const feedTitle = sql<string>`coalesce(${feed.customTitle}, ${feed.title})`;

const feedColumns = {
  id: feed.id,
  url: feed.url,
  siteUrl: feed.siteUrl,
  title: feedTitle,
  etag: feed.etag,
  lastModified: feed.lastModified,
  lastFetchedAt: feed.lastFetchedAt,
  lastError: feed.lastError,
  removedAt: feed.removedAt,
};

const postColumns = {
  id: post.id,
  feedId: post.feedId,
  feedTitle,
  url: post.url,
  title: post.title,
  author: post.author,
  date: post.sortAt,
};

function containsWord(word: string): SQL {
  const escaped = word.replace(/[\\%_]/g, "\\$&");
  const searchedText = sql`(${post.title} || ' ' || coalesce(${post.author}, '') || ' ' || ${feedTitle})`;
  return sql`${searchedText} like ${`%${escaped}%`} escape '\\'`;
}

@injectable()
export class Library {
  constructor(
    private readonly database = inject(LibraryDatabase),
    private readonly clock = inject(Clock),
  ) {}

  /** Includes removed feeds, so callers can offer to restore them. */
  async listFeeds(): Promise<Feed[]> {
    return this.database.orm
      .select(feedColumns)
      .from(feed)
      .orderBy(sql`${feedTitle} collate nocase`, feed.id);
  }

  /** Adding a feed that was removed brings it back, along with its posts and custom name. */
  async subscribe({ url, siteUrl, title }: FeedSubscription): Promise<Feed> {
    return this.database.orm
      .insert(feed)
      .values({ url, siteUrl, title: title ?? url, addedAt: this.clock.now() })
      .onConflictDoUpdate({ target: feed.url, set: { removedAt: null } })
      .returning(feedColumns)
      .get();
  }

  async renameFeed(feedId: number, customTitle: string | null): Promise<void> {
    await this.updateFeed(feedId, { customTitle });
  }

  async removeFeed(feedId: number): Promise<void> {
    await this.updateFeed(feedId, { removedAt: this.clock.now() });
  }

  async restoreFeed(feedId: number): Promise<void> {
    await this.updateFeed(feedId, { removedAt: null });
  }

  async saveFetchedFeed(feedId: number, parsed: ParsedFeed, validators: FeedValidators): Promise<void> {
    const now = this.clock.now();
    const updateFeed = this.updateFeed(feedId, {
      // Drizzle leaves undefined columns as they were.
      title: parsed.title ?? undefined,
      siteUrl: parsed.siteUrl ?? undefined,
      etag: validators.etag,
      lastModified: validators.lastModified,
      lastFetchedAt: now,
      lastError: null,
    });
    const upsertPosts = parsed.posts.map((parsedPost) => this.upsertPost(feedId, parsedPost, now));
    await this.database.orm.batch([updateFeed, ...upsertPosts]);
  }

  async saveUnchangedFetch(feedId: number): Promise<void> {
    await this.updateFeed(feedId, { lastFetchedAt: this.clock.now(), lastError: null });
  }

  async saveFetchError(feedId: number, message: string): Promise<void> {
    await this.updateFeed(feedId, { lastError: message });
  }

  async listPosts(filter: PostFilter, limit: number): Promise<Post[]> {
    const words = (filter.text ?? "").split(/\s+/).filter(Boolean);
    const isInFeed = filter.feedId === undefined ? undefined : eq(post.feedId, filter.feedId);
    return this.database.orm
      .select(postColumns)
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .where(and(isNull(feed.removedAt), isInFeed, ...words.map(containsWord)))
      .orderBy(desc(post.sortAt), desc(post.id))
      .limit(limit);
  }

  /** Includes posts of removed feeds, so a saved link keeps working. */
  async findPost(feedId: number, postId: number): Promise<PostDetails | null> {
    const found = await this.database.orm
      .select({ ...postColumns, guid: post.guid, feedUrl: feed.url })
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .where(and(eq(post.id, postId), eq(post.feedId, feedId)))
      .get();
    return found ?? null;
  }

  async recordOpened(postId: number): Promise<void> {
    await this.database.orm.insert(event).values({ postId, kind: "opened", occurredAt: this.clock.now() });
  }

  private updateFeed(feedId: number, changes: Partial<typeof feed.$inferInsert>) {
    return this.database.orm.update(feed).set(changes).where(eq(feed.id, feedId));
  }

  private upsertPost(feedId: number, parsed: ParsedPost, now: number) {
    const { guid, url, title, author, publishedAt } = parsed;
    // A post dated in the future would otherwise sit at the top of the list until that day.
    const sortAt = Math.min(publishedAt ?? now, now);
    return (
      this.database.orm
        .insert(post)
        .values({ feedId, guid, url, title, author, publishedAt, firstSeenAt: now, sortAt })
        // sortAt keeps its first value, so editing an old post doesn't move it.
        .onConflictDoUpdate({ target: [post.feedId, post.guid], set: { url, title, author, publishedAt } })
    );
  }
}
