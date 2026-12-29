import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { FakeContentFiles } from "../../test-support/FakeContentFiles.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { samplePost } from "../../test-support/sample-feeds.ts";
import { ContentCache } from "../ContentCache.ts";

const FEED_URL = "https://a.example/feed";
const LIMITS = { smallFileBytes: 10, smallTotalBytes: 20, largeTotalBytes: 100 };

function keyOf(guid: string) {
  return { feedUrl: FEED_URL, guid };
}

describe("ContentCache", () => {
  let databases: MigratedDatabases;
  let files: FakeContentFiles;
  let clock: FakeClock;
  let cache: ContentCache;

  beforeEach(async () => {
    databases = await MigratedDatabases.create();
    files = new FakeContentFiles();
    clock = new FakeClock();
    cache = new ContentCache(databases.cache, files, clock, LIMITS);
  });

  async function savePdf(guid: string, size: number): Promise<void> {
    clock.time += 1;
    await cache.saveSiteContent(keyOf(guid), { kind: "pdf", contents: new Uint8Array(size) });
  }

  async function savedSites(): Promise<unknown[]> {
    const sql = "SELECT guid FROM content_file WHERE name <> 'feed.html' ORDER BY used_at";
    const rows = await databases.cache.query({ sql });
    return rows.flat();
  }

  it("reports posts whose words were edited, but not new ones or changes in markup", async () => {
    const posts = ["same", "markup", "edited"].map((guid) => samplePost(guid, { html: "<p>Before</p>" }));
    expect(await cache.saveFeedContent(FEED_URL, posts)).toEqual([]);

    const refreshed = [
      samplePost("same", { html: "<p>Before</p>" }),
      samplePost("markup", { html: `<p class="new">Before</p>` }),
      samplePost("edited", { html: "<p>After</p>" }),
      samplePost("empty", { html: null }),
    ];
    expect(await cache.saveFeedContent(FEED_URL, refreshed)).toEqual(["edited"]);
    expect(await cache.findFeedContent(keyOf("markup"))).toBe(`<p class="new">Before</p>`);
    expect(await cache.findFeedContent(keyOf("empty"))).toBeNull();
  });

  it("replaces a page with the PDF that took its place", async () => {
    await cache.saveSiteContent(keyOf("a"), { kind: "html", html: "<p>Page</p>" });
    expect(await cache.findSiteContent(keyOf("a"))).toEqual({ kind: "html", html: "<p>Page</p>" });
    await savePdf("a", 3);
    expect(await cache.findSiteContent(keyOf("a"))).toEqual({ kind: "pdf", contents: new Uint8Array(3) });
    expect(await savedSites()).toEqual(["a"]);
  });

  it("removes finished posts first, then the least recently used, but never what a feed contained", async () => {
    await cache.saveFeedContent(FEED_URL, [samplePost("a", { html: "x".repeat(50) })]);
    for (const guid of ["a", "b", "c", "d"]) await savePdf(guid, 10);
    clock.time += 1;
    await cache.markUsed(keyOf("a"));
    await cache.saveText(keyOf("b"), "Still found");

    expect(await cache.isOverLimit()).toBe(true);
    await cache.evict([keyOf("c")]);
    expect(await savedSites()).toEqual(["d", "a"]);
    expect(await cache.isOverLimit()).toBe(false);
    expect(await cache.findSiteContent(keyOf("b"))).toBeNull();
    expect(await cache.findFeedContent(keyOf("a"))).toHaveLength(50);
    expect(await databases.cache.query({ sql: "SELECT text FROM content_text" })).toEqual([["Still found"]]);
  });

  it("limits large files apart from small ones, keeping the latest even when it's over by itself", async () => {
    await savePdf("small", 10);
    await savePdf("large", 50);
    await savePdf("huge", 500);
    await cache.evict([keyOf("huge")]);
    expect(await savedSites()).toEqual(["small", "huge"]);
  });

  it("moves bodies out of the database, continuing after an interruption", async () => {
    const insert = "INSERT INTO post_body (feed_url, guid, html, stored_at) VALUES (?, ?, ?, 5)";
    const guids = Array.from({ length: 30 }, (_, index) => `post ${index}`);
    await databases.cache.batch(guids.map((guid) => ({ sql: insert, params: [FEED_URL, guid, `Body of ${guid}`] })));

    files.remainingWrites = 25;
    await expect(cache.moveOldBodies()).rejects.toThrow("The disk is full");
    files.remainingWrites = Infinity;
    await cache.moveOldBodies();

    expect(await databases.cache.query({ sql: "SELECT count(*) FROM post_body" })).toEqual([[0]]);
    for (const guid of guids) expect(await cache.findFeedContent(keyOf(guid))).toBe(`Body of ${guid}`);
  });
});
