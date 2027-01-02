import { inject, injectable } from "@needle-di/core";
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, lt, not, or, type SQL, sql } from "drizzle-orm";
import { Clock } from "./Clock.ts";
import { LibraryDatabase } from "./Database.ts";
import type { ContentKey } from "./ContentFiles.ts";
import type { ParsedFeed, ParsedPost } from "./FeedParser.ts";
import type { Priority } from "./priority.ts";
import {
  event,
  feed,
  inboxState,
  post,
  postContent,
  postDone,
  postPriority,
  postProgress,
  savedList,
  savedPost,
} from "./library-schema.ts";
import type { FeedSubscription } from "./opml.ts";
import type { ContentSource, ContentStatus, SavedContent } from "./post-content.ts";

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
  priority: Priority | null;
  lastOpenedAt: number | null;
  doneAt: number | null;
  /** How much of the post has been read, out of 100. Null until some has. */
  readPercent: number | null;
  /** Null until its main content has been prepared. */
  content: SavedContent | null;
}

/** As much of a post as finding it by title needs. */
export type PostTitle = Pick<Post, "id" | "feedId" | "feedTitle" | "title" | "date">;

/** What finds a post's content, along with the post it belongs to. */
export interface PostContentKey extends ContentKey {
  id: number;
}

/** A post whose main content is still to be decided, or has to be again. */
export interface UnpreparedPost extends ContentKey {
  id: number;
  url: string | null;
  date: number;
  /** Whether there's earlier content to read meanwhile. */
  isReady: boolean;
  /** The version whose images are all that's left to save. Null when there's more to do. */
  imageSource: ContentSource | null;
}

export interface ReadyContent {
  source: ContentSource;
  wordCount: number;
  /** Whether the reader picked the source. */
  isChosen: boolean;
  /** Whether saving its images was tried, even if some couldn't be. */
  hasImages: boolean;
}

export interface ContentFailure {
  problem: string;
  /** The source the reader picked, if any. */
  choice: ContentSource | null;
  /** Whether trying again later may well work, as when offline. */
  isWorthRetrying: boolean;
}

/** Both out of 100. */
export interface ReadingProgress {
  furthestPercent: number;
  lastPercent: number;
}

export interface SavedList {
  id: number;
  name: string;
  postCount: number;
}

/** A list that a post was saved to. */
export interface SavedPlace {
  listId: number;
  listName: string;
  note: string | null;
}

export interface ListedPost extends Post {
  /** From when it was saved to the list being filtered by. Null without such a filter. */
  listNote: string | null;
}

/** A post along with what identifies its body in the cache. */
export interface PostDetails extends Post {
  /** Where the post was left, which can be before the furthest point. Null until some has been read. */
  lastPercent: number | null;
  guid: string;
  feedUrl: string;
  savedIn: SavedPlace[];
}

export interface PostFilter {
  text?: string;
  feedId?: number;
  /** Matches any of these. */
  priorities?: Priority[];
  /** Leaves out posts that aren't saved to this list, without changing the order as `listId` does. */
  savedTo?: number;
  /** Lists what was saved to a list instead: latest first, including posts of removed feeds. */
  listId?: number;
  prioritized?: boolean;
  unprioritized?: boolean;
  /** Matches by when a post was prioritized, rather than when it was published. */
  prioritizedSince?: number;
  prioritizedBefore?: number;
  since?: number;
  before?: number;
  /** Leaves out posts marked as done. */
  unfinished?: boolean;
  contentStatus?: ContentStatus;
  /** Lists reading history instead: opened posts, latest first, including those of removed feeds. */
  opened?: boolean;
}

export interface FeedValidators {
  etag: string | null;
  lastModified: string | null;
}

const MAX_FAILURES = 3;
const INBOX_STATE_ID = 1;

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

const contentColumns = {
  status: postContent.status,
  source: postContent.source,
  wordCount: postContent.wordCount,
  problem: postContent.problem,
};

const postColumns = {
  id: post.id,
  feedId: post.feedId,
  feedTitle,
  url: post.url,
  title: post.title,
  author: post.author,
  date: post.sortAt,
  priority: postPriority.priority,
  lastOpenedAt,
  doneAt: postDone.doneAt,
  readPercent: postProgress.percent,
  content: contentColumns,
};

function containsWord(word: string): SQL {
  const escaped = word.replace(/[\\%_]/g, "\\$&");
  const searchedText = sql`(${post.title} || ' ' || coalesce(${post.author}, '') || ' ' || ${feedTitle})`;
  return sql`${searchedText} like ${`%${escaped}%`} escape '\\'`;
}

/** Chosen posts stay listed after their feed is removed. */
function isListed({ opened, listId }: PostFilter): SQL | undefined {
  if (opened) return isNotNull(lastOpenedAt);
  if (listId !== undefined) return isNotNull(savedPost.postId);
  return isNull(feed.removedAt);
}

function sortDate({ opened, listId }: PostFilter) {
  if (opened) return lastOpenedAt;
  if (listId !== undefined) return savedPost.savedAt;
  return post.sortAt;
}

function hasContentStatus(status: ContentStatus): SQL {
  return status === "pending" ? isNull(postContent.postId) : eq(postContent.status, status);
}

function matchesFilter(filter: PostFilter): SQL | undefined {
  const { text = "", feedId, priorities, prioritized, unprioritized, prioritizedSince, prioritizedBefore } = filter;
  const { savedTo, since, before, unfinished, contentStatus } = filter;
  const words = text.split(/\s+/).filter(Boolean);
  // `and` leaves out conditions that are undefined.
  return and(
    isListed(filter),
    feedId === undefined ? undefined : eq(post.feedId, feedId),
    priorities && inArray(postPriority.priority, priorities),
    savedTo === undefined ? undefined : isNotNull(savedPost.postId),
    prioritized ? isNotNull(postPriority.postId) : undefined,
    unprioritized ? isNull(postPriority.postId) : undefined,
    prioritizedSince === undefined ? undefined : gte(postPriority.prioritizedAt, prioritizedSince),
    prioritizedBefore === undefined ? undefined : lt(postPriority.prioritizedAt, prioritizedBefore),
    unfinished ? isNull(postDone.postId) : undefined,
    contentStatus && hasContentStatus(contentStatus),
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

  /** Has the next refresh fetch every feed in full, even those that haven't changed. */
  async forgetValidators(): Promise<void> {
    await this.database.orm.update(feed).set({ etag: null, lastModified: null });
  }

  async saveFetchError(feedId: number, message: string): Promise<void> {
    await this.updateFeed(feedId, { lastError: message });
  }

  async listPosts(filter: PostFilter, limit: number): Promise<ListedPost[]> {
    const newestFirst = desc(sortDate(filter));
    return this.selectPosts(filter).orderBy(newestFirst, desc(post.id)).limit(limit);
  }

  /** Lists every post except those of removed feeds, newest first. */
  async listPostTitles(): Promise<PostTitle[]> {
    return this.database.orm
      .select({ id: post.id, feedId: post.feedId, feedTitle, title: post.title, date: post.sortAt })
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .where(isNull(feed.removedAt))
      .orderBy(desc(post.sortAt), desc(post.id));
  }

  async countPosts(filter: PostFilter): Promise<number> {
    return this.database.orm.$count(this.selectPosts(filter).as("matching"));
  }

  /** Includes posts of removed feeds, so a saved link keeps working. */
  async findPost(feedId: number, postId: number): Promise<PostDetails | null> {
    const found = await this.database.orm
      .select({ ...postColumns, lastPercent: postProgress.lastPercent, guid: post.guid, feedUrl: feed.url })
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .leftJoin(postPriority, eq(postPriority.postId, post.id))
      .leftJoin(postDone, eq(postDone.postId, post.id))
      .leftJoin(postProgress, eq(postProgress.postId, post.id))
      .leftJoin(postContent, eq(postContent.postId, post.id))
      .where(and(eq(post.id, postId), eq(post.feedId, feedId)))
      .get();
    if (!found) return null;
    const savedIn = await this.database.orm
      .select({ listId: savedList.id, listName: savedList.name, note: savedPost.note })
      .from(savedPost)
      .innerJoin(savedList, eq(savedList.id, savedPost.listId))
      .where(eq(savedPost.postId, postId))
      .orderBy(savedPost.savedAt, savedList.id);
    return { ...found, savedIn };
  }

  async listContentKeys(postIds: number[]): Promise<PostContentKey[]> {
    return this.database.orm
      .select({ id: post.id, feedUrl: feed.url, guid: post.guid })
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .where(inArray(post.id, postIds));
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

  /**
   * Newest first, with posts that only lack images after the rest. Leaves out posts that keep failing, which only the
   * reader can ask to try again.
   */
  async listUnprepared(retryFailed: boolean): Promise<UnpreparedPost[]> {
    const hasFailed = eq(postContent.status, "failed");
    const needsPreparing = or(isNull(postContent.postId), postContent.isOutdated, retryFailed ? hasFailed : undefined);
    const isWorthTrying = or(isNull(postContent.postId), lt(postContent.failures, MAX_FAILURES));
    const needsContent = sql<number>`(${and(needsPreparing, isWorthTrying)})`;
    const needsImages = and(eq(postContent.status, "ready"), not(postContent.hasImages));
    // The reading history still lists posts of removed feeds.
    const isListed = or(isNull(feed.removedAt), isNotNull(lastOpenedAt));
    const rows = await this.database.orm
      .select({
        id: post.id,
        guid: post.guid,
        url: post.url,
        date: post.sortAt,
        feedUrl: feed.url,
        status: postContent.status,
        source: postContent.source,
        needsContent,
      })
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .leftJoin(postContent, eq(postContent.postId, post.id))
      .where(and(isListed, or(needsContent, needsImages)))
      .orderBy(desc(needsContent), desc(post.sortAt), desc(post.id));
    return rows.map(({ status, source, needsContent, ...unprepared }) => ({
      ...unprepared,
      isReady: status === "ready",
      imageSource: needsContent ? null : source,
    }));
  }

  async findChosenSource(postId: number): Promise<ContentSource | null> {
    const chosen = await this.database.orm
      .select({ source: postContent.source })
      .from(postContent)
      .where(and(eq(postContent.postId, postId), postContent.isChosen))
      .get();
    return chosen?.source ?? null;
  }

  async saveReadyContent(postId: number, ready: ReadyContent): Promise<SavedContent> {
    const saved = { ...ready, status: "ready", problem: null, failures: 0, isOutdated: false } as const;
    return this.database.orm
      .insert(postContent)
      .values({ postId, ...saved })
      .onConflictDoUpdate({ target: postContent.postId, set: saved })
      .returning(contentColumns)
      .get();
  }

  async markImagesTried(postId: number): Promise<void> {
    await this.database.orm.update(postContent).set({ hasImages: true }).where(eq(postContent.postId, postId));
  }

  /** Returns what's saved afterwards, which is still the earlier content if that was to be kept. */
  async saveContentFailure(postId: number, failure: ContentFailure, keepsReady: boolean): Promise<SavedContent> {
    const { problem, choice, isWorthRetrying } = failure;
    const added = isWorthRetrying ? 0 : 1;
    const failures = sql`${postContent.failures} + ${added}`;
    if (keepsReady) {
      const kept = await this.database.orm
        .update(postContent)
        .set({ failures })
        .where(and(eq(postContent.postId, postId), eq(postContent.status, "ready")))
        .returning(contentColumns);
      if (kept[0]) return kept[0];
    }
    const failed = { status: "failed", problem, source: choice, isChosen: choice !== null, wordCount: null } as const;
    return this.database.orm
      .insert(postContent)
      .values({ postId, ...failed, failures: added })
      .onConflictDoUpdate({ target: postContent.postId, set: { ...failed, failures, isOutdated: false } })
      .returning(contentColumns)
      .get();
  }

  async forgetContent(postId: number): Promise<void> {
    await this.database.orm.delete(postContent).where(eq(postContent.postId, postId));
  }

  async listDonePosts(): Promise<ContentKey[]> {
    return this.database.orm
      .select({ feedUrl: feed.url, guid: post.guid })
      .from(postDone)
      .innerJoin(post, eq(post.id, postDone.postId))
      .innerJoin(feed, eq(feed.id, post.feedId));
  }

  async recordOpened(postId: number): Promise<void> {
    await this.database.orm.insert(event).values({ postId, kind: "opened", occurredAt: this.clock.now() });
  }

  async setPriority(postId: number, priority: Priority): Promise<void> {
    await this.database.orm
      .insert(postPriority)
      .values({ postId, priority, prioritizedAt: this.clock.now() })
      // prioritizedAt keeps its first value, as moving within the reading list isn't joining it again.
      .onConflictDoUpdate({ target: postPriority.postId, set: { priority } });
  }

  async clearPriorities(postIds: number[]): Promise<void> {
    await this.database.orm.delete(postPriority).where(inArray(postPriority.postId, postIds));
  }

  /** When the last batch was finished. Null if none was, or since that was cleared. */
  async findLastPrioritized(): Promise<number | null> {
    const state = await this.database.orm.select().from(inboxState).get();
    return state?.lastPrioritizedAt ?? null;
  }

  async saveLastPrioritized(): Promise<void> {
    const lastPrioritizedAt = this.clock.now();
    await this.database.orm
      .insert(inboxState)
      .values({ id: INBOX_STATE_ID, lastPrioritizedAt })
      .onConflictDoUpdate({ target: inboxState.id, set: { lastPrioritizedAt } });
  }

  async clearLastPrioritized(): Promise<void> {
    await this.database.orm.delete(inboxState);
  }

  async listSavedLists(): Promise<SavedList[]> {
    return this.database.orm
      .select({ id: savedList.id, name: savedList.name, postCount: count(savedPost.postId) })
      .from(savedList)
      .leftJoin(savedPost, eq(savedPost.listId, savedList.id))
      .groupBy(savedList.id)
      .orderBy(sql`${savedList.name} collate nocase`);
  }

  async createList(name: string): Promise<void> {
    await this.database.orm.insert(savedList).values({ name });
  }

  async renameList(listId: number, name: string): Promise<void> {
    await this.database.orm.update(savedList).set({ name }).where(eq(savedList.id, listId));
  }

  async deleteList(listId: number): Promise<void> {
    const removePosts = this.database.orm.delete(savedPost).where(eq(savedPost.listId, listId));
    const removeList = this.database.orm.delete(savedList).where(eq(savedList.id, listId));
    await this.database.orm.batch([removePosts, removeList]);
  }

  /** Creates the list if there's none with that name. Saving again replaces the note. */
  async saveToList(postId: number, listName: string, note: string | null): Promise<void> {
    const ensureList = this.database.orm.insert(savedList).values({ name: listName }).onConflictDoNothing();
    const listId = sql`(select ${savedList.id} from ${savedList} where ${savedList.name} = ${listName})`;
    const savePost = this.database.orm
      .insert(savedPost)
      .values({ listId, postId, note, savedAt: this.clock.now() })
      // savedAt keeps its first value, so editing a note doesn't move the post.
      .onConflictDoUpdate({ target: [savedPost.listId, savedPost.postId], set: { note } });
    await this.database.orm.batch([ensureList, savePost]);
  }

  async removeFromList(postId: number, listId: number): Promise<void> {
    await this.database.orm.delete(savedPost).where(and(eq(savedPost.postId, postId), eq(savedPost.listId, listId)));
  }

  async resetReadPercent(postId: number): Promise<void> {
    await this.database.orm.delete(postProgress).where(eq(postProgress.postId, postId));
  }

  /** Keeps the furthest anyone has read, so looking back at the start doesn't lose it. */
  async saveProgress(postId: number, { furthestPercent, lastPercent }: ReadingProgress): Promise<void> {
    await this.database.orm
      .insert(postProgress)
      .values({ postId, percent: furthestPercent, lastPercent })
      .onConflictDoUpdate({
        target: postProgress.postId,
        set: { percent: sql`max(${postProgress.percent}, excluded.percent)`, lastPercent },
      });
  }

  async markDone(postId: number): Promise<void> {
    await this.database.orm.insert(postDone).values({ postId, doneAt: this.clock.now() }).onConflictDoNothing();
  }

  async markNotDone(postId: number): Promise<void> {
    await this.database.orm.delete(postDone).where(eq(postDone.postId, postId));
  }

  private selectPosts(filter: PostFilter) {
    const listId = filter.listId ?? filter.savedTo;
    const isInList = listId === undefined ? sql`false` : eq(savedPost.listId, listId);
    return this.database.orm
      .select({ ...postColumns, listNote: savedPost.note })
      .from(post)
      .innerJoin(feed, eq(feed.id, post.feedId))
      .leftJoin(postPriority, eq(postPriority.postId, post.id))
      .leftJoin(postDone, eq(postDone.postId, post.id))
      .leftJoin(postProgress, eq(postProgress.postId, post.id))
      .leftJoin(postContent, eq(postContent.postId, post.id))
      .leftJoin(savedPost, and(eq(savedPost.postId, post.id), isInList))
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
