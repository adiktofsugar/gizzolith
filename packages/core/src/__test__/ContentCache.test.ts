import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { FakeContentFiles } from "../../test-support/FakeContentFiles.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { samplePost } from "../../test-support/sample-feeds.ts";
import { ContentCache } from "../ContentCache.ts";
import type { ContentFileName } from "../ContentFiles.ts";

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
    await cache.saveSiteContent(keyOf(guid), { kind: "pdf", contents: new Uint8Array(size) }, clock.time);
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
    await cache.saveSiteContent(keyOf("a"), { kind: "html", html: "<p>Page</p>" }, clock.time);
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

  it("finds the start of each text that was saved", async () => {
    await cache.saveText(keyOf("a"), "Once upon a time");
    await cache.saveText(keyOf("b"), "Short");
    await cache.saveText(keyOf("c"), "Not asked for");
    const postOpenings = await cache.findPostOpenings([keyOf("a"), keyOf("b"), keyOf("missing")], 9);
    expect(postOpenings).toHaveLength(2);
    expect(postOpenings).toContainEqual({ ...keyOf("a"), postOpening: "Once upon" });
    expect(postOpenings).toContainEqual({ ...keyOf("b"), postOpening: "Short" });
    expect(await cache.findPostOpenings([], 9)).toEqual([]);
  });

  it("limits large files apart from small ones, keeping the latest even when it's over by itself", async () => {
    await savePdf("small", 10);
    await savePdf("large", 50);
    await savePdf("huge", 500);
    await cache.evict([keyOf("huge")]);
    expect(await savedSites()).toEqual(["small", "huge"]);
  });

  it("measures what feeds contained apart from small and large files", async () => {
    const unused = { fileCount: 0, bytes: 0 };
    expect(await cache.measureUsage()).toEqual({
      feed: unused,
      small: { ...unused, limitBytes: 20 },
      large: { ...unused, limitBytes: 100 },
    });

    await cache.saveFeedContent(FEED_URL, [samplePost("a", { html: "x".repeat(50) }), samplePost("b", { html: "x" })]);
    await savePdf("a", 4);
    await savePdf("b", 10);
    await savePdf("c", 11);
    expect(await cache.measureUsage()).toEqual({
      feed: { fileCount: 2, bytes: 51 },
      small: { fileCount: 2, bytes: 14, limitBytes: 20 },
      large: { fileCount: 1, bytes: 11, limitBytes: 100 },
    });
  });

  it("deletes everything from sites at once, but not what feeds contained", async () => {
    await cache.saveFeedContent(FEED_URL, [samplePost("a", { html: "From the feed" })]);
    await cache.saveSiteContent(keyOf("a"), { kind: "html", html: "<p>Page</p>" }, clock.time);
    await savePdf("b", 50);
    await cache.deleteAllSiteContent();
    expect(await savedSites()).toEqual([]);
    expect(await cache.findSiteContent(keyOf("a"))).toBeNull();
    expect(await cache.findSiteContent(keyOf("b"))).toBeNull();
    expect(await cache.findFeedContent(keyOf("a"))).toBe("From the feed");
  });

  it("deletes what feeds contained apart from the rest", async () => {
    await cache.saveFeedContent(FEED_URL, [samplePost("a", { html: "From the feed" })]);
    await savePdf("a", 5);
    await cache.deleteAllFeedContent();
    expect(await cache.findFeedContent(keyOf("a"))).toBeNull();
    expect(await savedSites()).toEqual(["a"]);
  });

  function imageOf(size: number) {
    return { mediaType: "image/png", contents: new Uint8Array(size) };
  }

  it("finds saved images by address, and lists the others as missing", async () => {
    await cache.saveImage(keyOf("a"), "https://a.example/1.png", imageOf(3), clock.time);
    const urls = ["https://a.example/1.png", "https://a.example/2.png"];
    expect([...(await cache.findImages(keyOf("a"), urls))]).toEqual([["https://a.example/1.png", imageOf(3)]]);
    expect(await cache.listMissingImages(keyOf("a"), urls)).toEqual(["https://a.example/2.png"]);
    expect(await cache.listMissingImages(keyOf("b"), urls)).toEqual(urls);

    await cache.deleteSiteContent(keyOf("a"));
    expect(await cache.listMissingImages(keyOf("a"), urls)).toEqual(urls);
  });

  it("misses an image whose file is gone, so it can be downloaded again", async () => {
    const url = "https://a.example/1.png";
    await cache.saveImage(keyOf("a"), url, imageOf(3), clock.time);
    const [row] = await databases.cache.query({ sql: "SELECT name FROM content_file" });
    await files.delete(keyOf("a"), row![0] as ContentFileName);
    expect((await cache.findImages(keyOf("a"), [url])).size).toBe(0);
    expect(await cache.listMissingImages(keyOf("a"), [url])).toEqual([url]);
  });

  it("removes a post together with its images, and keeps all of the latest", async () => {
    for (const guid of ["a", "b"]) {
      await savePdf(guid, 8);
      await cache.saveImage(keyOf(guid), "https://a.example/1.png", imageOf(8), clock.time);
    }
    clock.time += 1;
    await cache.markUsed(keyOf("a"));
    await cache.evict([]);
    expect(await savedSites()).toEqual(["a", "a"]);

    await cache.saveImage(keyOf("a"), "https://a.example/2.png", imageOf(8), 0);
    await cache.evict([]);
    expect(await savedSites()).toEqual(["a", "a", "a"]);
  });

  it("removes older posts first when none were opened, whichever was downloaded first", async () => {
    const pdf = { kind: "pdf", contents: new Uint8Array(10) } as const;
    await cache.saveSiteContent(keyOf("new"), pdf, 3);
    await cache.saveSiteContent(keyOf("middle"), pdf, 2);
    await cache.saveSiteContent(keyOf("old"), pdf, 1);
    await cache.evict([]);
    expect(await savedSites()).toEqual(["middle", "new"]);
  });

  it("still counts a post as opened after it's downloaded again", async () => {
    await savePdf("a", 10);
    await cache.markUsed(keyOf("a"));
    await cache.saveSiteContent(keyOf("a"), { kind: "pdf", contents: new Uint8Array(9) }, 1);
    expect(await databases.cache.query({ sql: "SELECT size, used_at FROM content_file" })).toEqual([[9, clock.time]]);
  });
});
