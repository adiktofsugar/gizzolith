import { when } from "mobx";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { FakeContentFiles } from "../../test-support/FakeContentFiles.ts";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { FakeSnapshots } from "../../test-support/FakeSnapshots.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { resultOf } from "../../test-support/result-of.ts";
import { rssDocument } from "../../test-support/sample-feeds.ts";
import { ContentCache } from "../ContentCache.ts";
import type { ContentQueue } from "../ContentQueue.ts";
import { FeedFetcher } from "../FeedFetcher.ts";
import { FeedParser } from "../FeedParser.ts";
import { FeedStore } from "../FeedStore.ts";
import { Library } from "../Library.ts";

const ALPHA_URL = "https://a.example/feed";
const BETA_URL = "https://b.example/feed";

describe("FeedStore", () => {
  const startQueue = vi.fn();
  let clock: FakeClock;
  let http: FakeHttp;
  let snapshots: FakeSnapshots;
  let library: Library;
  let store: FeedStore;

  beforeEach(async () => {
    startQueue.mockReset();
    http = new FakeHttp();
    http.pages.set(ALPHA_URL, { body: rssDocument("Alpha", [{ title: "A1" }]), headers: { etag: '"a1"' } });
    http.pages.set(BETA_URL, { body: rssDocument("Beta", [{ title: "B1" }]) });

    const databases = await MigratedDatabases.create();
    clock = new FakeClock();
    snapshots = new FakeSnapshots();
    library = new Library(databases.library, clock);
    const contents = new ContentCache(databases.cache, new FakeContentFiles(), clock);
    store = new FeedStore(library, new FeedFetcher(http, new FeedParser()), contents, snapshots, {
      start: startQueue,
    } as unknown as ContentQueue);
  });

  async function postTitles(): Promise<string[]> {
    const posts = await library.listPosts({}, 100);
    return posts.map((post) => post.title).sort();
  }

  it("adds a feed with its posts, and refuses to add it twice", async () => {
    await store.addFeed(ALPHA_URL);
    expect(store.feeds.map((feed) => feed.title)).toEqual(["Alpha"]);
    expect(await postTitles()).toEqual(["A1"]);
    await store.addFeed(ALPHA_URL);
    expect(store.asyncStates.addFeed.error).toEqual(new Error("You already have Alpha"));
  });

  it("refreshes the rest when one feed fails, then clears the error once it recovers", async () => {
    await store.addFeed(ALPHA_URL);
    await store.addFeed(BETA_URL);
    http.unreachable.add(ALPHA_URL);
    http.pages.set(BETA_URL, { body: rssDocument("Beta", [{ title: "B1" }, { title: "B2" }]) });

    await store.refreshAll({ retryFailed: true });
    expect(await postTitles()).toEqual(["A1", "B1", "B2"]);
    expect(store.feeds.map((feed) => feed.lastError)).toEqual(["could not connect", null]);
    expect(store.isRefreshing).toBe(false);

    http.unreachable.clear();
    await store.refreshAll({ retryFailed: true });
    expect(store.feeds.map((feed) => feed.lastError)).toEqual([null, null]);
  });

  it("asks only for changes when refreshing, after taking a snapshot", async () => {
    await store.addFeed(ALPHA_URL);
    http.requests.length = 0;
    expect(startQueue).toHaveBeenLastCalledWith({ retryFailed: false });
    await store.refreshAll({ retryFailed: true });
    expect(startQueue).toHaveBeenLastCalledWith({ retryFailed: true });
    expect(http.requests).toEqual([{ url: ALPHA_URL, headers: { "if-none-match": '"a1"' } }]);
    expect(snapshots.dailyCount).toBe(1);
  });

  it("knows when feeds last answered, whether or not they had changed", async () => {
    expect(store.lastCheckedAt).toBeNull();
    await store.addFeed(ALPHA_URL);
    const addedAt = clock.time;
    clock.time += 1000;
    http.unreachable.add(ALPHA_URL);
    await store.refreshAll({ retryFailed: false });
    expect(store.lastCheckedAt).toBe(addedAt);

    http.unreachable.clear();
    await store.refreshAll({ retryFailed: false });
    expect(store.lastCheckedAt).toBe(clock.time);
  });

  it("fetches feeds that are imported during a refresh", async () => {
    await store.addFeed(BETA_URL);
    const opml = new Blob([store.exportOpml()]);
    await store.removeFeed(store.feeds[0]!.id);
    await store.addFeed(ALPHA_URL);
    http.pages.set(BETA_URL, { body: rssDocument("Beta", [{ title: "B1" }, { title: "B2" }]) });

    const isImported = when(() => store.feeds.length === 2);
    const get = http.get.bind(http);
    vi.spyOn(http, "get").mockImplementationOnce(async (...request) => {
      await isImported;
      return get(...request);
    });
    const refreshing = store.refreshAll({ retryFailed: false });
    await when(() => store.isRefreshing);
    await Promise.all([refreshing, store.importOpml(opml)]);
    expect(await postTitles()).toEqual(["A1", "B1", "B2"]);
  });

  it("moves a removed feed to the removed list until it's restored", async () => {
    const feed = await resultOf(store.addFeed(ALPHA_URL));
    await store.removeFeed(feed.id);
    expect([store.feeds.length, store.removedFeeds.length]).toEqual([0, 1]);
    await store.restoreFeed(feed.id);
    expect([store.feeds.length, store.removedFeeds.length]).toEqual([1, 0]);
  });

  it("imports the feeds it exported, skipping ones already present", async () => {
    await store.addFeed(ALPHA_URL);
    await store.addFeed(BETA_URL);
    const opml = new Blob([store.exportOpml()]);
    expect(await resultOf(store.importOpml(opml))).toBe(0);

    await store.removeFeed(store.feeds[0]!.id);
    expect(await resultOf(store.importOpml(opml))).toBe(1);
    expect(store.feeds.map((feed) => feed.url)).toEqual([ALPHA_URL, BETA_URL]);
  });
});
