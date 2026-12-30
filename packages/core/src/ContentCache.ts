import { inject, injectable } from "@needle-di/core";
import { and, asc, count, eq, ne, type SQL, sql } from "drizzle-orm";
import pMap from "p-map";
import { contentFile, contentText, postBody } from "./cache-schema.ts";
import { Clock } from "./Clock.ts";
import { type ContentFileName, ContentFiles, type ContentKey } from "./ContentFiles.ts";
import { CacheDatabase } from "./Database.ts";
import type { ParsedPost } from "./FeedParser.ts";
import { htmlToText } from "./plain-text.ts";

const MEGABYTE = 1_000_000;
const CONCURRENT_FILES = 4;
const MOVED_AT_ONCE = 20;

export interface ContentLimits {
  /** The largest file that counts as small. */
  smallFileBytes: number;
  smallTotalBytes: number;
  largeTotalBytes: number;
}

const DEFAULT_LIMITS: ContentLimits = {
  smallFileBytes: 20 * MEGABYTE,
  smallTotalBytes: 1000 * MEGABYTE,
  largeTotalBytes: 3000 * MEGABYTE,
};

export interface SpaceUsed {
  fileCount: number;
  bytes: number;
}

export interface LimitedSpace extends SpaceUsed {
  limitBytes: number;
}

export interface ContentUsage {
  /** What feeds themselves contained, which is only removed when the reader asks. */
  feed: SpaceUsed;
  small: LimitedSpace;
  large: LimitedSpace;
}

/** One version of a post. The HTML is empty when it has nothing to show. */
export type ContentBody = { kind: "html"; html: string } | { kind: "pdf"; contents: Uint8Array };

type ContentFile = typeof contentFile.$inferSelect;

function isFile(key: ContentKey, name: ContentFileName) {
  return and(isOfPost(key), eq(contentFile.name, name));
}

function isOfPost({ feedUrl, guid }: ContentKey) {
  return and(eq(contentFile.feedUrl, feedUrl), eq(contentFile.guid, guid));
}

function describeKey({ feedUrl, guid }: ContentKey): string {
  return JSON.stringify([feedUrl, guid]);
}

/** Keeps the content of posts for reading offline, within limits on how much space that takes. */
@injectable()
export class ContentCache {
  constructor(
    private readonly database = inject(CacheDatabase),
    private readonly files = inject(ContentFiles),
    private readonly clock = inject(Clock),
    private readonly limits = DEFAULT_LIMITS,
  ) {}

  /** Returns the guids of posts that were already saved, but with other words. */
  async saveFeedContent(feedUrl: string, posts: ParsedPost[]): Promise<string[]> {
    const editedGuids: string[] = [];
    const saveOne = async ({ guid, html }: ParsedPost): Promise<void> => {
      if (html === null) return;
      const key = { feedUrl, guid };
      const saved = await this.findFeedContent(key);
      if (saved === html) return;
      await this.saveFile(key, "feed.html", new TextEncoder().encode(html), this.clock.now());
      const isEdited = saved !== null && htmlToText(saved) !== htmlToText(html);
      if (isEdited) editedGuids.push(guid);
    };
    await pMap(posts, saveOne, { concurrency: CONCURRENT_FILES });
    return editedGuids;
  }

  /** Not cleaned yet, so it isn't safe to show. */
  async findFeedContent(key: ContentKey): Promise<string | null> {
    return this.readText(key, "feed.html");
  }

  async saveSiteContent(key: ContentKey, content: ContentBody): Promise<void> {
    const now = this.clock.now();
    if (content.kind === "pdf") {
      await this.saveFile(key, "site.pdf", content.contents, now);
      await this.deleteFile(key, "site.html");
    } else {
      await this.saveFile(key, "site.html", new TextEncoder().encode(content.html), now);
      await this.deleteFile(key, "site.pdf");
    }
  }

  /** Returns null when it was never saved, or has been removed to save space. */
  async findSiteContent(key: ContentKey): Promise<ContentBody | null> {
    const html = await this.readText(key, "site.html");
    if (html !== null) return { kind: "html", html };
    const contents = await this.files.read(key, "site.pdf");
    return contents && { kind: "pdf", contents };
  }

  async deleteSiteContent(key: ContentKey): Promise<void> {
    await this.deleteFile(key, "site.html");
    await this.deleteFile(key, "site.pdf");
  }

  /** Posts download this again when they're opened. */
  async deleteAllSiteContent(): Promise<void> {
    await this.deleteFiles(ne(contentFile.name, "feed.html"));
  }

  /** Can't be undone, since a feed may no longer have it. */
  async deleteAllFeedContent(): Promise<void> {
    await this.deleteFiles(eq(contentFile.name, "feed.html"));
  }

  async saveText(key: ContentKey, text: string): Promise<void> {
    await this.database.orm
      .insert(contentText)
      .values({ ...key, text })
      .onConflictDoUpdate({ target: [contentText.feedUrl, contentText.guid], set: { text: sql`excluded.text` } });
  }

  async markUsed(key: ContentKey): Promise<void> {
    await this.database.orm.update(contentFile).set({ usedAt: this.clock.now() }).where(isOfPost(key));
  }

  async measureUsage(): Promise<ContentUsage> {
    const { smallFileBytes, smallTotalBytes, largeTotalBytes } = this.limits;
    const group = sql<keyof ContentUsage>`case
      when ${contentFile.name} = 'feed.html' then 'feed'
      when ${contentFile.size} > ${smallFileBytes} then 'large'
      else 'small'
    end`;
    const totals = await this.database.orm
      .select({ group, fileCount: count(), bytes: sql<number>`sum(${contentFile.size})` })
      .from(contentFile)
      .groupBy(sql`1`);
    const usageOf = (name: keyof ContentUsage): SpaceUsed => {
      const total = totals.find((candidate) => candidate.group === name);
      return { fileCount: total?.fileCount ?? 0, bytes: total?.bytes ?? 0 };
    };
    return {
      feed: usageOf("feed"),
      small: { ...usageOf("small"), limitBytes: smallTotalBytes },
      large: { ...usageOf("large"), limitBytes: largeTotalBytes },
    };
  }

  /** Large files have a limit of their own, so one of them can't push out hundreds of articles. */
  async isOverLimit(): Promise<boolean> {
    const { small, large } = await this.measureUsage();
    return [small, large].some(({ bytes, limitBytes }) => bytes > limitBytes);
  }

  /**
   * Removes finished posts first, then those unused for longest. What feeds themselves contained is kept, since a
   * feed may no longer have it.
   */
  async evict(finished: ContentKey[]): Promise<void> {
    const leastRecentFirst = await this.database.orm
      .select()
      .from(contentFile)
      .where(ne(contentFile.name, "feed.html"))
      .orderBy(asc(contentFile.usedAt));
    const small = leastRecentFirst.filter((file) => file.size <= this.limits.smallFileBytes);
    const large = leastRecentFirst.filter((file) => file.size > this.limits.smallFileBytes);
    const finishedKeys = new Set(finished.map(describeKey));
    await this.evictUntil(this.limits.smallTotalBytes, small, finishedKeys);
    await this.evictUntil(this.limits.largeTotalBytes, large, finishedKeys);
  }

  /** Bodies used to be rows in the cache. Each goes once its file is written, so stopping partway loses nothing. */
  async moveOldBodies(): Promise<void> {
    while (true) {
      const bodies = await this.database.orm.select().from(postBody).limit(MOVED_AT_ONCE);
      if (bodies.length === 0) return;
      for (const { feedUrl, guid, html, storedAt } of bodies) {
        await this.saveFile({ feedUrl, guid }, "feed.html", new TextEncoder().encode(html), storedAt);
        await this.database.orm.delete(postBody).where(and(eq(postBody.feedUrl, feedUrl), eq(postBody.guid, guid)));
      }
    }
  }

  private async evictUntil(limit: number, leastRecentFirst: ContentFile[], finishedKeys: Set<string>): Promise<void> {
    // The latest is probably being read, even if it's over the limit by itself.
    const removable = leastRecentFirst.slice(0, -1);
    const isFinished = (file: ContentFile) => finishedKeys.has(describeKey(file));
    const finished = removable.filter(isFinished);
    const unfinished = removable.filter((file) => !isFinished(file));

    let total = leastRecentFirst.reduce((sum, file) => sum + file.size, 0);
    for (const file of [...finished, ...unfinished]) {
      if (total <= limit) return;
      await this.deleteFile(file, file.name);
      total -= file.size;
    }
  }

  private async readText(key: ContentKey, name: ContentFileName): Promise<string | null> {
    const contents = await this.files.read(key, name);
    return contents && new TextDecoder().decode(contents);
  }

  private async saveFile(key: ContentKey, name: ContentFileName, contents: Uint8Array, usedAt: number): Promise<void> {
    const { feedUrl, guid } = key;
    const size = contents.length;
    // The row goes last, so it can't list a file that was never written.
    await this.files.write(key, name, contents);
    await this.database.orm
      .insert(contentFile)
      .values({ feedUrl, guid, name, size, usedAt })
      .onConflictDoUpdate({
        target: [contentFile.feedUrl, contentFile.guid, contentFile.name],
        set: { size, usedAt },
      });
  }

  private async deleteFiles(condition: SQL): Promise<void> {
    const files = await this.database.orm.select().from(contentFile).where(condition);
    await pMap(files, (file) => this.deleteFile(file, file.name), { concurrency: CONCURRENT_FILES });
  }

  private async deleteFile(key: ContentKey, name: ContentFileName): Promise<void> {
    // The row goes last, so a file can't be left taking up space that nothing counts.
    await this.files.delete(key, name);
    await this.database.orm.delete(contentFile).where(isFile(key, name));
  }
}
