import { inject, injectable } from "@needle-di/core";
import pLimit, { type LimitFunction } from "p-limit";
import { HttpFetcher } from "../src/HttpFetcher.ts";
import { describeError } from "../src/plain-text.ts";
import type { SmallWebFeed } from "../src/small-web-list.ts";
import { VECTOR_SIZE } from "../src/SmallWebWordVectors.ts";
import { SmallWebFeedReader } from "./SmallWebFeedReader.ts";
import { type IndexedFeed, SmallWebFiles } from "./SmallWebFiles.ts";

export const SOURCE_URL = "https://raw.githubusercontent.com/kagisearch/smallweb/main/smallweb.txt";

const MAX_REQUESTS = 100;
// Thousands of these blogs are on the same few services.
const MAX_REQUESTS_PER_SITE = 4;
const DEFAULT_SAVE_INTERVAL = 1000;
const MAX_LOGGED_REASONS = 10;

type FeedsByUrl = Map<string, IndexedFeed>;
/** Why each feed that couldn't be read failed, by address. */
type Failures = Map<string, string>;

interface UpdateOptions {
  /** Also reads the saved feeds that couldn't be read before. */
  retryUnread?: boolean;
}

function isUnread({ title, description }: SmallWebFeed): boolean {
  return title === null && description === null;
}

/** Node's fetch only says "fetch failed", and has the reason as its cause. */
function describeFailure(error: unknown): string {
  const hasCause = error instanceof Error && error.cause !== undefined;
  const reason = hasCause ? error.cause : error;
  // The message names the host, so each would look like a different reason.
  if (reason instanceof Error && "code" in reason && typeof reason.code === "string") return reason.code;
  return describeError(reason);
}

/** Roughly the domain someone registered. It's also `co.uk`, but that only makes those a little slower. */
function siteOf(url: string): string {
  const { hostname } = new URL(url);
  return hostname.split(".").slice(-2).join(".");
}

function logReasons(failures: Failures): void {
  const failuresByReason = Map.groupBy(failures.values(), (reason) => reason);
  const reasonCounts = [...failuresByReason].map(([reason, { length }]) => ({ reason, count: length }));
  reasonCounts.sort((a, b) => b.count - a.count);
  for (const { reason, count } of reasonCounts.slice(0, MAX_LOGGED_REASONS)) console.log(`  ${count}: ${reason}`);
}

/** Makes the saved feeds match Kagi's list, reading only the ones that are new. */
@injectable()
export class SmallWebUpdater {
  private readonly limitAll = pLimit(MAX_REQUESTS);
  private readonly siteLimits = new Map<string, LimitFunction>();

  constructor(
    private readonly http = inject(HttpFetcher),
    private readonly reader = inject(SmallWebFeedReader),
    private readonly files = inject(SmallWebFiles),
    private readonly saveInterval = DEFAULT_SAVE_INTERVAL,
  ) {}

  async update({ retryUnread = false }: UpdateOptions = {}): Promise<void> {
    const sourceUrls = await this.downloadSourceUrls();
    const savedFeeds = this.files.readFeeds();
    if (sourceUrls.size < savedFeeds.length / 2) {
      throw new Error(`Kagi's list only has ${sourceUrls.size} feeds, but ${savedFeeds.length} are saved`);
    }

    const listedFeeds = savedFeeds.filter((feed) => sourceUrls.has(feed.url));
    const keptFeeds = retryUnread ? listedFeeds.filter((feed) => !isUnread(feed)) : listedFeeds;
    const feedsByUrl: FeedsByUrl = new Map(keptFeeds.map((feed) => [feed.url, feed]));
    const newUrls = [...sourceUrls].filter((url) => !feedsByUrl.has(url));
    const removedCount = savedFeeds.length - listedFeeds.length;
    console.log(`${newUrls.length} feeds to read, ${removedCount} to remove, ${keptFeeds.length} unchanged`);

    const firstFailures = await this.addFeeds(newUrls, feedsByUrl);
    console.log(`Trying ${firstFailures.size} again`);
    const failures = await this.addFeeds([...firstFailures.keys()], feedsByUrl);
    // They can still be found by their address.
    for (const url of failures.keys()) {
      const vector = new Int8Array(VECTOR_SIZE);
      feedsByUrl.set(url, { url, title: null, description: null, siteUrl: null, vector });
    }
    this.files.saveFeeds(feedsByUrl.values());

    console.log(`Saved ${feedsByUrl.size} feeds. ${failures.size} new ones couldn't be read.`);
    logReasons(failures);
  }

  private async downloadSourceUrls(): Promise<Set<string>> {
    const response = await this.http.get(SOURCE_URL);
    response.assertSuccess();
    // Some lines have several addresses, far apart.
    const words = response.text().split(/\s+/);
    return new Set(words.filter((word) => URL.canParse(word)));
  }

  private async addFeeds(urls: string[], feedsByUrl: FeedsByUrl): Promise<Failures> {
    const failures: Failures = new Map();
    let finishedCount = 0;

    const addFeed = async (url: string): Promise<void> => {
      try {
        feedsByUrl.set(url, await this.reader.read(url));
      } catch (error) {
        failures.set(url, describeFailure(error));
      }
      finishedCount += 1;
      if (finishedCount % this.saveInterval !== 0) return;
      // If this is interrupted, the next run continues from here.
      this.files.saveFeeds(feedsByUrl.values());
      console.log(`Tried ${finishedCount} of ${urls.length}, ${failures.size} failed`);
      logReasons(failures);
    };

    await Promise.all(urls.map((url) => this.limitSite(url)(() => this.limitAll(() => addFeed(url)))));
    return failures;
  }

  private limitSite(url: string): LimitFunction {
    const site = siteOf(url);
    const limit = this.siteLimits.get(site) ?? pLimit(MAX_REQUESTS_PER_SITE);
    this.siteLimits.set(site, limit);
    return limit;
  }
}
