import { beforeEach, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { FakeContentFiles } from "../../test-support/FakeContentFiles.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import { ContentCache } from "../ContentCache.ts";
import { Library, type ListedPost } from "../Library.ts";
import { PostOpeningStore } from "../PostOpeningStore.ts";

const FEED_URL = "https://a.example/feed";

let contents: ContentCache;
let store: PostOpeningStore;
let first: ListedPost;
let second: ListedPost;

beforeEach(async () => {
  const databases = await MigratedDatabases.create();
  const clock = new FakeClock();
  const library = new Library(databases.library, clock);
  contents = new ContentCache(databases.cache, new FakeContentFiles(), clock);
  store = new PostOpeningStore(library, contents);

  const feed = await library.subscribe({ url: FEED_URL, title: "Alpha", siteUrl: null });
  const posts = [samplePost("First"), samplePost("Second")];
  await library.saveFetchedFeed(feed.id, sampleFeed("Alpha", posts), { etag: null, lastModified: null });
  [first] = (await library.listPosts({ text: "First" }, 1)) as [ListedPost];
  [second] = (await library.listPosts({ text: "Second" }, 1)) as [ListedPost];
});

it("has the opening of each post with text", async () => {
  await contents.saveText({ feedUrl: FEED_URL, guid: "First" }, "First It begins.");
  await store.load([first, second]);
  expect([...store.postOpenings]).toEqual([[first.id, "It begins."]]);
});

it("keeps the newest result when requests overlap", async () => {
  await contents.saveText({ feedUrl: FEED_URL, guid: "First" }, "It begins.");
  const outdated = store.load([first]);
  const latest = store.load([]);
  await Promise.all([outdated, latest]);
  expect(store.postOpenings.size).toBe(0);
});
