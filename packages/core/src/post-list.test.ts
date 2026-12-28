import { expect, it } from "vitest";
import { FakeClock } from "../test-support/fake-clock.ts";
import { createMigratedDatabases } from "../test-support/migrated-databases.ts";
import { sampleFeed, samplePost } from "../test-support/sample-feeds.ts";
import { Library } from "./library.ts";
import { PostList } from "./post-list.ts";

it("loads long lists a page at a time", async () => {
  const databases = await createMigratedDatabases();
  const library = new Library(databases.library, new FakeClock());
  const feed = await library.subscribe({ url: "https://a.example/feed", title: "Alpha", siteUrl: null });
  const posts = Array.from({ length: 150 }, (_, index) => samplePost(`Post ${index}`));
  await library.saveFetchedFeed(feed.id, sampleFeed("Alpha", posts), { etag: null, lastModified: null });

  const list = new PostList(library);
  await list.show({});
  expect([list.posts.length, list.hasMore]).toEqual([100, true]);
  await list.showMore();
  expect([list.posts.length, list.hasMore]).toEqual([150, false]);
});
