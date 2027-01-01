import { inject, injectable } from "@needle-di/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { and, count, eq, ne, type SQL, sql } from "drizzle-orm";
import pMap from "p-map";
import { contentFile, contentText } from "./cache-schema.ts";
import { Clock } from "./Clock.ts";
import { type ContentFileName, ContentFiles, type ContentKey, type ImageFileName } from "./ContentFiles.ts";
import { CacheDatabase } from "./Database.ts";
import type { ParsedPost } from "./FeedParser.ts";
import { htmlToText } from "./plain-text.ts";

const MEGABYTE = 1_000_000;
const CONCURRENT_FILES = 4;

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

export interface SavedImage {
  mediaType: string;
  contents: Uint8Array;
}

/** The first part of a post's text. */
export interface PostOpening extends ContentKey {
  postOpening: string;
}

type ContentFile = typeof contentFile.$inferSelect;

interface NewFile {
  contents: Uint8Array;
  mediaType?: string;
  /** Stands in for when the post was last opened, until it is. */
  postDate: number;
}

function nameImage(url: string): ImageFileName {
  const hash = sha256(utf8ToBytes(url));
  return `image-${bytesToHex(hash)}`;
}

function isImageName(name: ContentFileName): name is ImageFileName {
  return name.startsWith("image-");
}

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
    const now = this.clock.now();
    const saveOne = async ({ guid, html, publishedAt }: ParsedPost): Promise<void> => {
      if (html === null) return;
      const key = { feedUrl, guid };
      const saved = await this.findFeedContent(key);
      if (saved === html) return;
      const postDate = Math.min(publishedAt ?? now, now);
      await this.saveFile(key, "feed.html", { contents: new TextEncoder().encode(html), postDate });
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

  async saveSiteContent(key: ContentKey, content: ContentBody, postDate: number): Promise<void> {
    if (content.kind === "pdf") {
      await this.saveFile(key, "site.pdf", { contents: content.contents, postDate });
      await this.deleteFile(key, "site.html");
    } else {
      await this.saveFile(key, "site.html", { contents: new TextEncoder().encode(content.html), postDate });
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

  /** Includes images, even those in the feed's version. */
  async deleteSiteContent(key: ContentKey): Promise<void> {
    await this.deleteFiles(and(isOfPost(key), ne(contentFile.name, "feed.html")));
  }

  async saveImage(key: ContentKey, url: string, image: SavedImage, postDate: number): Promise<void> {
    await this.saveFile(key, nameImage(url), { ...image, postDate });
  }

  /** Finds saved images by address, leaving out the rest. */
  async findImages(key: ContentKey, urls: string[]): Promise<Map<string, SavedImage>> {
    const saved = await this.listImages(key);
    const images = new Map<string, SavedImage>();
    const readOne = async (url: string): Promise<void> => {
      const file = saved.get(nameImage(url));
      if (!file) return;
      const contents = await this.files.read(key, file.name);
      if (contents) images.set(url, { contents, mediaType: file.mediaType ?? "" });
      // Something else removed the file. While it's listed, it wouldn't be downloaded again.
      else await this.deleteFile(key, file.name);
    };
    await pMap(urls, readOne, { concurrency: CONCURRENT_FILES });
    return images;
  }

  async listMissingImages(key: ContentKey, urls: string[]): Promise<string[]> {
    const saved = await this.listImages(key);
    return urls.filter((url) => !saved.has(nameImage(url)));
  }

  async deleteImagesExcept(key: ContentKey, urls: string[]): Promise<void> {
    const saved = await this.listImages(key);
    const keptNames = new Set<ContentFileName>(urls.map(nameImage));
    const unused = [...saved.keys()].filter((name) => !keptNames.has(name));
    for (const name of unused) await this.deleteFile(key, name);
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

  /** Leaves out posts whose text was never saved. */
  async findPostOpenings(keys: ContentKey[], length: number): Promise<PostOpening[]> {
    if (keys.length === 0) return [];
    const wanted = keys.map(({ feedUrl, guid }) => sql`(${feedUrl}, ${guid})`);
    return this.database.orm
      .select({
        feedUrl: contentText.feedUrl,
        guid: contentText.guid,
        postOpening: sql<string>`substr(${contentText.text}, 1, ${length})`,
      })
      .from(contentText)
      .where(sql`(${contentText.feedUrl}, ${contentText.guid}) in (values ${sql.join(wanted, sql`, `)})`);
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
    const files = await this.database.orm.select().from(contentFile);
    const usedAt = new Map<string, number>();
    for (const file of files) {
      const post = describeKey(file);
      usedAt.set(post, Math.max(usedAt.get(post) ?? 0, file.usedAt));
    }
    const removable = files.filter((file) => file.name !== "feed.html");
    const small = removable.filter((file) => file.size <= this.limits.smallFileBytes);
    const large = removable.filter((file) => file.size > this.limits.smallFileBytes);
    const finishedPosts = new Set(finished.map(describeKey));
    await this.evictUntil(this.limits.smallTotalBytes, small, usedAt, finishedPosts);
    await this.evictUntil(this.limits.largeTotalBytes, large, usedAt, finishedPosts);
  }

  /** Removes whole posts, since an article that lost some of its images is hardly better than one that lost all. */
  private async evictUntil(
    limit: number,
    files: ContentFile[],
    usedAt: Map<string, number>,
    finishedPosts: Set<string>,
  ): Promise<void> {
    const filesByPost = Map.groupBy(files, describeKey);
    const leastRecentFirst = [...filesByPost.keys()].sort((a, b) => usedAt.get(a)! - usedAt.get(b)!);
    // The latest is probably being read, even if it's over the limit by itself.
    const removable = leastRecentFirst.slice(0, -1);
    const finished = removable.filter((post) => finishedPosts.has(post));
    const unfinished = removable.filter((post) => !finishedPosts.has(post));

    let total = files.reduce((sum, file) => sum + file.size, 0);
    for (const post of [...finished, ...unfinished]) {
      if (total <= limit) return;
      for (const file of filesByPost.get(post)!) {
        await this.deleteFile(file, file.name);
        total -= file.size;
      }
    }
  }

  private async listImages(key: ContentKey): Promise<Map<ContentFileName, ContentFile>> {
    const files = await this.database.orm.select().from(contentFile).where(isOfPost(key));
    const images = files.filter((file) => isImageName(file.name));
    return new Map(images.map((file) => [file.name, file]));
  }

  private async readText(key: ContentKey, name: ContentFileName): Promise<string | null> {
    const contents = await this.files.read(key, name);
    return contents && new TextDecoder().decode(contents);
  }

  private async saveFile(key: ContentKey, name: ContentFileName, file: NewFile): Promise<void> {
    const { feedUrl, guid } = key;
    const { contents, mediaType = null, postDate } = file;
    const size = contents.length;
    // The row goes last, so it can't list a file that was never written.
    await this.files.write(key, name, contents);
    await this.database.orm
      .insert(contentFile)
      .values({ feedUrl, guid, name, size, mediaType, usedAt: postDate })
      // usedAt stays as it was, since the post may have been opened.
      .onConflictDoUpdate({
        target: [contentFile.feedUrl, contentFile.guid, contentFile.name],
        set: { size, mediaType },
      });
  }

  private async deleteFiles(condition: SQL | undefined): Promise<void> {
    const files = await this.database.orm.select().from(contentFile).where(condition);
    await pMap(files, (file) => this.deleteFile(file, file.name), { concurrency: CONCURRENT_FILES });
  }

  private async deleteFile(key: ContentKey, name: ContentFileName): Promise<void> {
    // The row goes last, so a file can't be left taking up space that nothing counts.
    await this.files.delete(key, name);
    await this.database.orm.delete(contentFile).where(isFile(key, name));
  }
}
