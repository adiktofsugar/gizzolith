import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../test-support/fake-clock.ts";
import type { InMemoryDatabase } from "../test-support/in-memory-database.ts";
import { createMigratedDatabases } from "../test-support/migrated-databases.ts";
import { sampleFeed, samplePost } from "../test-support/sample-feeds.ts";
import { type Feed, Library, type PostFilter } from "./library.ts";

const NO_VALIDATORS = { etag: null, lastModified: null };

describe("Library", () => {
  let database: InMemoryDatabase;
  let clock: FakeClock;
  let library: Library;
  let alpha: Feed;
  let beta: Feed;

  beforeEach(async () => {
    database = (await createMigratedDatabases()).library;
    clock = new FakeClock();
    library = new Library(database, clock);

    alpha = await library.subscribe({ url: "https://a.example/feed", title: "Alpha", siteUrl: null });
    beta = await library.subscribe({ url: "https://b.example/feed", title: "Beta", siteUrl: null });
    const alphaPosts = [
      samplePost("Old news", { publishedAt: Date.parse("2026-12-01") }),
      samplePost("Fresh news", { publishedAt: Date.parse("2026-12-10"), author: "Ann" }),
    ];
    const betaPosts = [samplePost("100% real", { publishedAt: Date.parse("2026-12-05") })];
    await library.saveFetchedFeed(alpha.id, sampleFeed("Alpha", alphaPosts), NO_VALIDATORS);
    await library.saveFetchedFeed(beta.id, sampleFeed("Beta", betaPosts), NO_VALIDATORS);
  });

  async function titles(filter: PostFilter = {}): Promise<string[]> {
    const posts = await library.listPosts(filter, 100);
    return posts.map((post) => post.title);
  }

  it("lists posts from every feed, newest first", async () => {
    expect(await titles()).toEqual(["Fresh news", "100% real", "Old news"]);
  });

  it.each([
    ["every word, across title and feed", { text: "news alpha" }, ["Fresh news", "Old news"]],
    ["the author", { text: "ann" }, ["Fresh news"]],
    ["nothing when one word is missing", { text: "fresh beta" }, []],
    ["% as an ordinary character", { text: "%" }, ["100% real"]],
  ])("filters by text, matching %s", async (_description, filter, expected) => {
    expect(await titles(filter)).toEqual(expected);
  });

  it("filters by feed", async () => {
    expect(await titles({ feedId: beta.id })).toEqual(["100% real"]);
  });

  it("dates a post from the future by when it arrived, so it can't stick to the top", async () => {
    const post = samplePost("From 2030", { publishedAt: Date.parse("2030-01-01") });
    await library.saveFetchedFeed(beta.id, sampleFeed("Beta", [post]), NO_VALIDATORS);
    const [newest] = await library.listPosts({}, 1);
    expect(newest).toMatchObject({ title: "From 2030", date: clock.time });
  });

  it("updates an edited post in place, and keeps posts the feed has dropped", async () => {
    const edited = samplePost("Old news, corrected", { guid: "Old news", publishedAt: Date.parse("2026-12-18") });
    await library.saveFetchedFeed(alpha.id, sampleFeed("Alpha", [edited]), NO_VALIDATORS);
    expect(await titles()).toEqual(["Fresh news", "100% real", "Old news, corrected"]);
  });

  it("hides a removed feed's posts, and restores them along with its custom name", async () => {
    await library.renameFeed(alpha.id, "My Alpha");
    await library.removeFeed(alpha.id);
    expect(await titles()).toEqual(["100% real"]);

    await library.restoreFeed(alpha.id);
    expect(await titles()).toHaveLength(3);
    const feeds = await library.listFeeds();
    expect(feeds.map((feed) => feed.title)).toContain("My Alpha");
  });

  it("restores a removed feed when its address is added again", async () => {
    await library.removeFeed(alpha.id);
    const readded = await library.subscribe({ url: alpha.url, title: "Alpha", siteUrl: null });
    expect(readded).toMatchObject({ id: alpha.id, removedAt: null });
  });

  it("finds a post only under its own feed, even once that feed is removed", async () => {
    const [post] = await library.listPosts({ feedId: alpha.id }, 1);
    await library.removeFeed(alpha.id);
    expect(await library.findPost(alpha.id, post!.id)).toEqual({ ...post, guid: "Fresh news", feedUrl: alpha.url });
    expect(await library.findPost(beta.id, post!.id)).toBeNull();
  });

  it("refuses to delete history", async () => {
    const [post] = await library.listPosts({}, 1);
    await library.recordOpened(post!.id);
    await expect(database.writeBatch([{ sql: "DELETE FROM event" }])).rejects.toThrow("append-only");
    expect(await database.query("SELECT post_id, kind FROM event")).toEqual([{ post_id: post!.id, kind: "opened" }]);
  });
});
