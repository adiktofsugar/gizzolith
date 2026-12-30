import { expect, it, vi } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import type { FeedStore } from "../FeedStore.ts";
import { Library } from "../Library.ts";
import { PriorityCleanupStore } from "../PriorityCleanupStore.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

it("lists what was prioritized within a range, and clears only that", async () => {
  const databases = await MigratedDatabases.create();
  const clock = new FakeClock();
  const library = new Library(databases.library, clock);
  const reportPostsChanged = vi.fn();
  const store = new PriorityCleanupStore(library, clock, { reportPostsChanged } as unknown as FeedStore);
  const feed = await library.subscribe({ url: "https://a.example/feed", title: "Alpha", siteUrl: null });
  const parsed = sampleFeed("Alpha", [samplePost("Earlier"), samplePost("Lately"), samplePost("Never")]);
  await library.saveFetchedFeed(feed.id, parsed, { etag: null, lastModified: null });
  const findPost = async (text: string) => (await library.listPosts({ text }, 1))[0]!;
  await library.setPriority((await findPost("Earlier")).id, "low");
  clock.time += 10 * DAY_MS;
  await library.setPriority((await findPost("Lately")).id, "high");

  await store.load("all");
  expect(store.total).toBe(2);
  await store.load("week");
  expect(store.posts.map((post) => post.title)).toEqual(["Lately"]);

  await store.clear();
  expect(reportPostsChanged).toHaveBeenCalledOnce();
  await store.load("all");
  expect(store.posts.map((post) => post.title)).toEqual(["Earlier"]);
});
