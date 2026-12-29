import { inject, injectable } from "@needle-di/core";
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { Clock } from "./Clock.ts";
import { LibraryDatabase } from "./Database.ts";
import type { ParsedFeed, ParsedPost } from "./FeedParser.ts";
import type { Excitement } from "./excitement.ts";
import { event, feed, post, postContent, postDone, postLabel, postProgress, postTag } from "./library-schema.ts";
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
  excitement: Excitement | null;
  lastOpenedAt: number | null;
  doneAt: number | null;
  /** How much of the post has been read, out of 100. Null until some has. */
  readPercent: number | null;
}

export interface TagCount {
  name: string;
  postCount: number;
}

/** A post along with what identifies its body in the cache. */
export interface PostDetails extends Post {
  guid: string;
  feedUrl: string;
  tags: string[];
}

export interface PostFilter {
  text?: string;
  feedId?: number;
  excitement?: Excitement;
  tag?: string;
  unlabeled?: boolean;
  since?: number;
  before?: number;
  /** Leaves out posts marked as done. */
  unfinished?: boolean;
  /** Lists reading history instead: opened posts, latest first, including those of removed feeds. */
  opened?: boolean;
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

const lastOpenedAt = sql<number | null>`(
  select max(${event.occurredAt}) from ${event} where ${event.postId} = ${post.id} and ${event.kind} = 'opened'
)`;

const postColumns = {
  id: post.id,
  feedId: post.feedId,
  feedTitle,
  url: post.url,
  title: post.title,
  author: post.author,
  date: post.sortAt,
  excitement: postLabel.excitement,
  lastOpenedAt,
  doneAt: postDone.doneAt,
  readPercent: postProgress.percent,
};

function containsWord(word: string): SQL {
  const escaped = word.replace(/[\\%_]/g, "\\$&");
  const searchedText = sql`(${post.title} || ' ' || coalesce(${post.author}, '') || ' ' || ${feedTitle})`;
  return sql`${searchedText} like ${`%${escaped}%`} escape '\\'`;
}

function hasTag(name: string): SQL {
  return sql`exists (select 1 from ${postTag} where ${postTag.postId} = ${post.id} and ${postTag.name} = ${name})`;
}

function matchesFilter(filter: PostFilter): SQL | undefined {
  const { text = "", feedId, excitement, tag, unlabeled, since, before, unfinished, opened } = filter;
  const words = text.split(/\s+/).filter(Boolean);
  // `and` leaves out conditions that are undefined.
  return and(
    opened ? isNotNull(lastOpenedAt) : isNull(feed.removedAt),
    feedId === undefined ? undefined : eq(post.feedId, feedId),
    excitement && eq(postLabel.excitement, excitement),
    tag === undefined ? undefined : hasTag(tag),
    unlabeled ? isNull(postLabel.postId) : undefined,
    unfinished ? isNull(postDone.postId) : undefined,
    since === undefined ? undefined : gte(post.sortAt, since),
    before === undefined ? undefined : lt(post.sortAt, before),
    ...words.map(containsWord),
  );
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
    const newestFirst = desc(filter.opened ? lastOpenedAt : post.sortAt);
    return this.selectPosts(filter).orderBy(newestFirst, desc(post.id)).limit(limit);
  }

  async pickRandomPosts(filter: PostFilter, limit: number): Promise<Post[]> {
    return this.selectPosts(filter).orderBy(sql`random()`).limit(limit);
  }

  /** Includes posts of removed feeds, so a saved link keeps working. */
  async findPost(feedId: number, postId: number): Promise<PostDetails | null> {
    const found = await this.database.orm
      .select({ ...postColumns, guid: post.guid, feedUrl: feed.url })
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .leftJoin(postLabel, eq(postLabel.postId, post.id))
      .leftJoin(postDone, eq(postDone.postId, post.id))
      .leftJoin(postProgress, eq(postProgress.postId, post.id))
      .where(and(eq(post.id, postId), eq(post.feedId, feedId)))
      .get();
    if (!found) return null;
    const tags = await this.database.orm
      .select({ name: postTag.name })
      .from(postTag)
      .where(eq(postTag.postId, postId))
      .orderBy(postTag.name);
    return { ...found, tags: tags.map((tag) => tag.name) };
  }

  /** Has edited posts prepared again. What was saved for them stays readable until then. */
  async markContentOutdated(feedId: number, guids: string[]): Promise<void> {
    if (guids.length === 0) return;
    const editedPosts = this.database.orm
      .select({ id: post.id })
      .from(post)
      .where(and(eq(post.feedId, feedId), inArray(post.guid, guids)));
    await this.database.orm
      .update(postContent)
      .set({ isOutdated: true, failures: 0 })
      .where(inArray(postContent.postId, editedPosts));
  }

  async recordOpened(postId: number): Promise<void> {
    await this.database.orm.insert(event).values({ postId, kind: "opened", occurredAt: this.clock.now() });
  }

  async setExcitement(postId: number, excitement: Excitement): Promise<void> {
    await this.database.orm
      .insert(postLabel)
      .values({ postId, excitement, labeledAt: this.clock.now() })
      // labeledAt keeps its first value, so changing an old label doesn't count as labeling another post today.
      .onConflictDoUpdate({ target: postLabel.postId, set: { excitement } });
  }

  async clearExcitement(postId: number): Promise<void> {
    await this.database.orm.delete(postLabel).where(eq(postLabel.postId, postId));
  }

  /** Lists every tag in use, alphabetically. */
  async listTags(): Promise<TagCount[]> {
    return this.database.orm
      .select({ name: postTag.name, postCount: count() })
      .from(postTag)
      .innerJoin(post, eq(post.id, postTag.postId))
      .innerJoin(feed, eq(feed.id, post.feedId))
      .where(isNull(feed.removedAt))
      .groupBy(postTag.name)
      .orderBy(postTag.name);
  }

  async setTags(postId: number, names: string[]): Promise<void> {
    const removeOld = this.database.orm.delete(postTag).where(eq(postTag.postId, postId));
    const addNew = names.map((name) => this.database.orm.insert(postTag).values({ postId, name }));
    await this.database.orm.batch([removeOld, ...addNew]);
  }

  async resetReadPercent(postId: number): Promise<void> {
    await this.database.orm.delete(postProgress).where(eq(postProgress.postId, postId));
  }

  /** Keeps the furthest anyone has read, so looking back at the start doesn't lose it. */
  async saveReadPercent(postId: number, percent: number): Promise<void> {
    await this.database.orm
      .insert(postProgress)
      .values({ postId, percent })
      .onConflictDoUpdate({
        target: postProgress.postId,
        set: { percent: sql`max(${postProgress.percent}, excluded.percent)` },
      });
  }

  async markDone(postId: number): Promise<void> {
    await this.database.orm.insert(postDone).values({ postId, doneAt: this.clock.now() }).onConflictDoNothing();
  }

  async markNotDone(postId: number): Promise<void> {
    await this.database.orm.delete(postDone).where(eq(postDone.postId, postId));
  }

  /** Counts posts that were labeled, or marked as done instead of being labeled. */
  async countSortedSince(time: number): Promise<number> {
    const isDoneWithoutLabel = and(isNull(postLabel.postId), gte(postDone.doneAt, time));
    const counted = await this.database.orm
      .select({ total: count() })
      .from(post)
      .leftJoin(postLabel, eq(postLabel.postId, post.id))
      .leftJoin(postDone, eq(postDone.postId, post.id))
      .where(or(gte(postLabel.labeledAt, time), isDoneWithoutLabel))
      .get();
    return counted?.total ?? 0;
  }

  private selectPosts(filter: PostFilter) {
    return this.database.orm
      .select(postColumns)
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .leftJoin(postLabel, eq(postLabel.postId, post.id))
      .leftJoin(postDone, eq(postDone.postId, post.id))
      .leftJoin(postProgress, eq(postProgress.postId, post.id))
      .where(matchesFilter(filter));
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
