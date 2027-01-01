import { expect, it, vi } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import { Library, type Post } from "../Library.ts";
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

it("starts with more than a page when asked to", async () => {
  const listPosts = vi.fn().mockResolvedValue([]);
  const store = new PostListStore({ listPosts } as unknown as Library);
  await store.show({ feedId: 1 }, 230);
  expect(listPosts).toHaveBeenLastCalledWith({ feedId: 1 }, 231);
  await store.show({ feedId: 2 }, 5);
  expect(listPosts).toHaveBeenLastCalledWith({ feedId: 2 }, 101);
});

it("follows showing and showing more separately, and keeps the newest result", async () => {
  const showing = Promise.withResolvers<Post[]>();
  const showingMore = Promise.withResolvers<Post[]>();
  const listPosts = vi.fn().mockReturnValueOnce(showing.promise).mockReturnValueOnce(showingMore.promise);
  const store = new PostListStore({ listPosts } as unknown as Library);
  const { show, showMore } = store.asyncStates;
  const shown = store.show({});
  const shownMore = store.showMore();
  expect([show.isLoading, showMore.isLoading]).toEqual([true, true]);

  showingMore.resolve([{ id: 2 } as Post]);
  await shownMore;
  expect([show.isLoading, showMore.isLoading]).toEqual([true, false]);
  showing.resolve([{ id: 1 } as Post]);
  await shown;
  expect(show.isLoading).toBe(false);
  expect(store.posts.map((post) => post.id)).toEqual([2]);
});

it("asks for the same page again after failing to show more", async () => {
  const page = Array.from({ length: 101 }, (_, id) => ({ id }) as Post);
  const listPosts = vi.fn().mockResolvedValueOnce(page).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(page);
  const store = new PostListStore({ listPosts } as unknown as Library);
  await store.show({});
  await store.showMore();
  expect(store.asyncStates.showMore.error).toEqual(new Error("offline"));
  expect(store.posts).toHaveLength(100);
  await store.showMore();
  expect(listPosts).toHaveBeenLastCalledWith({}, 201);
});
