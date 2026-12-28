import { expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import { Library } from "../Library.ts";
import { PostListStore } from "../PostListStore.ts";

it("loads long lists a page at a time", async () => {
  const databases = await MigratedDatabases.create();
  const library = new Library(databases.library, new FakeClock());
  const feed = await library.subscribe({ url: "https://a.example/feed", title: "Alpha", siteUrl: null });
  const posts = Array.from({ length: 150 }, (_, index) => samplePost(`Post ${index}`));
  await library.saveFetchedFeed(feed.id, sampleFeed("Alpha", posts), { etag: null, lastModified: null });

  const store = new PostListStore(library);
  await store.show({});
  expect([store.posts.length, store.hasMore]).toEqual([100, true]);
  await store.showMore();
  expect([store.posts.length, store.hasMore]).toEqual([150, false]);
});
