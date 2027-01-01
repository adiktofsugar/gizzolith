import fs from "node:fs";
import path from "node:path";
import pLimit, { type LimitFunction } from "p-limit";
import { FeedParser } from "../src/FeedParser.ts";
import { describeError } from "../src/plain-text.ts";
import { formatSmallWebList, parseSmallWebList, type SmallWebFeed } from "../src/small-web-list.ts";
import { NodeHttpFetcher } from "./NodeHttpFetcher.ts";

const SOURCE_URL = "https://raw.githubusercontent.com/kagisearch/smallweb/main/smallweb.txt";
const LIST_FILE = path.join(import.meta.dirname, "../src/small-web-feeds.tsv");

const MAX_REQUESTS = 100;
// Thousands of these blogs are on the same few services.
const MAX_REQUESTS_PER_SITE = 4;
const FEED_TIMEOUT_MS = 20_000;
const MAX_DESCRIPTION_LENGTH = 300;
const SAVE_INTERVAL = 1000;
const MAX_LOGGED_REASONS = 10;

const http = new NodeHttpFetcher();
const parser = new FeedParser();

async function downloadSourceUrls(): Promise<Set<string>> {
  const response = await http.get(SOURCE_URL);
  response.assertSuccess();
  // Some lines have several addresses, far apart.
  const words = response.text().split(/\s+/);
  return new Set(words.filter((word) => URL.canParse(word)));
}

function readSavedFeeds(): SmallWebFeed[] {
  if (!fs.existsSync(LIST_FILE)) return [];
  return parseSmallWebList(fs.readFileSync(LIST_FILE, "utf8"));
}

function saveFeeds(feeds: Iterable<SmallWebFeed>): void {
  const sortedFeeds = [...feeds].sort((a, b) => (a.url < b.url ? -1 : 1));
  fs.writeFileSync(LIST_FILE, formatSmallWebList(sortedFeeds));
}

function shorten(text: string | null): string | null {
  if (text === null || text.length <= MAX_DESCRIPTION_LENGTH) return text;
  return `${text.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd()}...`;
}

async function describeFeed(url: string): Promise<SmallWebFeed> {
  const response = await http.get(url, { timeoutMs: FEED_TIMEOUT_MS });
  response.assertSuccess();
  const { title, description, siteUrl } = parser.parse(response.text(), response.finalUrl);
  const isSameHost = siteUrl !== null && new URL(siteUrl).host === new URL(url).host;
  return { url, title, description: shorten(description), siteUrl: isSameHost ? null : siteUrl };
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

const sourceUrls = await downloadSourceUrls();
const savedFeeds = readSavedFeeds();
if (sourceUrls.size < savedFeeds.length / 2) {
  throw new Error(`Kagi's list only has ${sourceUrls.size} feeds, but ${savedFeeds.length} are saved`);
}

const keptFeeds = savedFeeds.filter((feed) => sourceUrls.has(feed.url));
const feedsByUrl = new Map(keptFeeds.map((feed) => [feed.url, feed]));
const newUrls = [...sourceUrls].filter((url) => !feedsByUrl.has(url));
const removedCount = savedFeeds.length - keptFeeds.length;
console.log(`${newUrls.length} feeds to add, ${removedCount} to remove, ${keptFeeds.length} unchanged`);

const limitAll = pLimit(MAX_REQUESTS);
const siteLimits = new Map<string, LimitFunction>();

function limitSite(url: string): LimitFunction {
  const site = siteOf(url);
  const limit = siteLimits.get(site) ?? pLimit(MAX_REQUESTS_PER_SITE);
  siteLimits.set(site, limit);
  return limit;
}

function logReasons(failures: Map<string, string>): void {
  const failuresByReason = Map.groupBy(failures.values(), (reason) => reason);
  const reasonCounts = [...failuresByReason].map(([reason, { length }]) => ({ reason, count: length }));
  reasonCounts.sort((a, b) => b.count - a.count);
  for (const { reason, count } of reasonCounts.slice(0, MAX_LOGGED_REASONS)) console.log(`  ${count}: ${reason}`);
}

/** Returns why each feed that couldn't be read failed, by address. */
async function addFeeds(urls: string[]): Promise<Map<string, string>> {
  const failures = new Map<string, string>();
  let finishedCount = 0;

  async function addFeed(url: string): Promise<void> {
    try {
      feedsByUrl.set(url, await describeFeed(url));
    } catch (error) {
      failures.set(url, describeFailure(error));
    }
    finishedCount += 1;
    if (finishedCount % SAVE_INTERVAL !== 0) return;
    // If this is interrupted, the next run continues from here.
    saveFeeds(feedsByUrl.values());
    console.log(`Tried ${finishedCount} of ${urls.length}, ${failures.size} failed`);
    logReasons(failures);
  }

  await Promise.all(urls.map((url) => limitSite(url)(() => limitAll(() => addFeed(url)))));
  return failures;
}

const firstFailures = await addFeeds(newUrls);
console.log(`Trying ${firstFailures.size} again`);
const failures = await addFeeds([...firstFailures.keys()]);
// They can still be found by their address.
for (const url of failures.keys()) feedsByUrl.set(url, { url, title: null, description: null, siteUrl: null });
saveFeeds(feedsByUrl.values());

console.log(`Saved ${feedsByUrl.size} feeds. ${failures.size} new ones couldn't be read.`);
logReasons(failures);
