import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import type { InMemoryDatabase } from "../../test-support/InMemoryDatabase.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import { type Feed, Library, type PostFilter } from "../Library.ts";

const NO_VALIDATORS = { etag: null, lastModified: null };

describe("Library", () => {
  let database: InMemoryDatabase;
  let clock: FakeClock;
  let library: Library;
  let alpha: Feed;
  let beta: Feed;

  beforeEach(async () => {
    database = (await MigratedDatabases.create()).library;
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
    const { listNote: _listNote, ...listed } = post!;
    await library.removeFeed(alpha.id);
    expect(await library.findPost(alpha.id, post!.id)).toEqual({
      ...listed,
      lastPercent: null,
      guid: "Fresh news",
      feedUrl: alpha.url,
      savedIn: [],
    });
    expect(await library.findPost(beta.id, post!.id)).toBeNull();
  });

  async function findPostId(title: string): Promise<number> {
    const [post] = await library.listPosts({ text: title }, 1);
    return post!.id;
  }

  it("filters by priority", async () => {
    await library.setPriority(await findPostId("Fresh news"), "high");
    await library.setPriority(await findPostId("Old news"), "low");
    expect(await titles({ priorities: ["high"] })).toEqual(["Fresh news"]);
    expect(await titles({ prioritized: true })).toEqual(["Fresh news", "Old news"]);
    expect(await titles({ unprioritized: true })).toEqual(["100% real"]);
  });

  it("finds what identifies the content of some posts", async () => {
    const id = await findPostId("100% real");
    expect(await library.listContentKeys([id])).toEqual([{ id, feedUrl: beta.url, guid: "100% real" }]);
  });

  async function listCounts(): Promise<[string, number][]> {
    const lists = await library.listSavedLists();
    return lists.map((list) => [list.name, list.postCount]);
  }

  async function findListId(name: string): Promise<number> {
    const lists = await library.listSavedLists();
    return lists.find((list) => list.name === name)!.id;
  }

  it("starts with one list, and creates others as posts are saved to them", async () => {
    expect(await listCounts()).toEqual([["Favorites", 0]]);
    const freshId = await findPostId("Fresh news");
    await library.saveToList(freshId, "favorites", "So good");
    await library.saveToList(freshId, "essays", null);
    await library.saveToList(await findPostId("Old news"), "Favorites", null);
    expect(await listCounts()).toEqual([["essays", 1], ["Favorites", 2]]);
    const fresh = await library.findPost(alpha.id, freshId);
    expect(fresh?.savedIn).toMatchObject([
      { listName: "Favorites", note: "So good" },
      { listName: "essays", note: null },
    ]);
  });

  it("lists what was saved to a list, latest first, even from removed feeds", async () => {
    const realId = await findPostId("100% real");
    await library.saveToList(realId, "Favorites", "Typo");
    clock.time += 1000;
    await library.saveToList(await findPostId("Old news"), "Favorites", null);
    await library.saveToList(realId, "Other", "Elsewhere");
    clock.time += 1000;
    await library.saveToList(realId, "Favorites", "Fixed");
    await library.removeFeed(beta.id);

    const listId = await findListId("Favorites");
    const saved = await library.listPosts({ listId }, 10);
    expect(saved.map((post) => [post.title, post.listNote])).toEqual([["Old news", null], ["100% real", "Fixed"]]);
    expect(await library.countPosts({ listId })).toBe(2);

    await library.removeFromList(realId, listId);
    expect(await titles({ listId })).toEqual(["Old news"]);
    expect((await library.findPost(beta.id, realId))?.savedIn).toMatchObject([{ listName: "Other" }]);
  });

  it("narrows posts down to a list, in their usual order and without removed feeds", async () => {
    await library.saveToList(await findPostId("Fresh news"), "Favorites", null);
    await library.saveToList(await findPostId("100% real"), "Favorites", null);
    await library.saveToList(await findPostId("Old news"), "Other", null);
    const savedTo = await findListId("Favorites");
    expect(await titles({ savedTo })).toEqual(["Fresh news", "100% real"]);
    expect(await titles({ savedTo, feedId: alpha.id })).toEqual(["Fresh news"]);
    await library.removeFeed(beta.id);
    expect(await titles({ savedTo })).toEqual(["Fresh news"]);
  });

  it("filters by several priorities at once", async () => {
    await library.setPriority(await findPostId("Fresh news"), "high");
    await library.setPriority(await findPostId("100% real"), "mediocre");
    await library.setPriority(await findPostId("Old news"), "low");
    expect(await titles({ priorities: ["high", "low"] })).toEqual(["Fresh news", "Old news"]);
  });

  it("renames and deletes lists, keeping the posts themselves", async () => {
    const freshId = await findPostId("Fresh news");
    await library.saveToList(freshId, "Favorites", null);
    await library.createList("Later");
    await library.renameList(await findListId("Later"), "Someday");
    await library.deleteList(await findListId("Favorites"));
    expect(await listCounts()).toEqual([["Someday", 0]]);
    expect((await library.findPost(alpha.id, freshId))?.savedIn).toEqual([]);
    expect(await titles()).toHaveLength(3);
  });

  it("remembers the furthest a post has been read, and where it was left", async () => {
    const postId = await findPostId("Fresh news");
    const findProgress = async () => {
      const found = await library.findPost(alpha.id, postId);
      return [found?.readPercent, found?.lastPercent];
    };
    expect(await findProgress()).toEqual([null, null]);
    await library.saveProgress(postId, { furthestPercent: 60, lastPercent: 60.4 });
    await library.saveProgress(postId, { furthestPercent: 20, lastPercent: 20.25 });
    expect(await findProgress()).toEqual([60, 20.25]);
    await library.saveProgress(postId, { furthestPercent: 100, lastPercent: 100 });
    expect(await findProgress()).toEqual([100, 100]);

    await library.resetReadPercent(postId);
    expect(await findProgress()).toEqual([null, null]);
    await library.saveProgress(postId, { furthestPercent: 10, lastPercent: 10 });
    expect(await findProgress()).toEqual([10, 10]);
  });

  it("filters by date", async () => {
    const since = Date.parse("2026-12-05");
    const before = Date.parse("2026-12-10");
    expect(await titles({ since, before })).toEqual(["100% real"]);
  });

  it("finds priorities by when they were chosen, and clears only those asked for", async () => {
    const [oldId, freshId, realId] = [await findPostId("Old news"), await findPostId("Fresh news"), await findPostId("100% real")];
    await library.setPriority(oldId, "high");
    clock.time += 1000;
    await library.setPriority(freshId, "high");
    await library.setPriority(realId, "high");
    await library.removeFeed(beta.id);

    expect(await titles({ prioritizedSince: clock.time })).toEqual(["Fresh news"]);
    expect(await titles({ prioritizedBefore: clock.time })).toEqual(["Old news"]);
    await library.clearPriorities([freshId]);
    await library.restoreFeed(beta.id);
    expect(await titles({ priorities: ["high"] })).toEqual(["100% real", "Old news"]);
  });

  it("forgets what lets feeds answer that nothing changed", async () => {
    await library.saveFetchedFeed(alpha.id, sampleFeed("Alpha", []), { etag: "a", lastModified: "b" });
    await library.forgetValidators();
    const [feed] = await library.listFeeds();
    expect(feed).toMatchObject({ id: alpha.id, etag: null, lastModified: null });
  });

  it("changes a priority without changing when it was first chosen", async () => {
    const postId = await findPostId("Fresh news");
    await library.setPriority(postId, "high");
    const firstPrioritizedAt = clock.time;
    clock.time += 1000;
    await library.setPriority(postId, "low");
    const reprioritized = await library.findPost(alpha.id, postId);
    expect(reprioritized?.priority).toBe("low");
    expect(await titles({ prioritizedSince: firstPrioritizedAt })).toEqual(["Fresh news"]);
    expect(await titles({ prioritizedSince: clock.time })).toEqual([]);
  });

  it("leaves out done posts until they're marked as not done, whether or not they were opened", async () => {
    const postId = await findPostId("Fresh news");
    await library.recordOpened(postId);
    expect(await titles({ unfinished: true })).toHaveLength(3);
    await library.markDone(postId);
    await library.markDone(postId);
    expect(await titles({ unfinished: true })).toEqual(["100% real", "Old news"]);
    expect(await titles()).toHaveLength(3);
    await library.markNotDone(postId);
    expect(await titles({ unfinished: true })).toHaveLength(3);
  });

  it("remembers only the last time a batch was finished, until that's cleared", async () => {
    expect(await library.findLastPrioritized()).toBeNull();
    await library.saveLastPrioritized();
    clock.time += 1000;
    await library.saveLastPrioritized();
    expect(await library.findLastPrioritized()).toBe(clock.time);
    await library.clearLastPrioritized();
    expect(await library.findLastPrioritized()).toBeNull();
  });

  it("lists each opened post once, by its last opening, even from removed feeds", async () => {
    const freshId = await findPostId("Fresh news");
    const realId = await findPostId("100% real");
    for (const postId of [freshId, realId, freshId]) {
      clock.time += 1000;
      await library.recordOpened(postId);
    }
    await library.removeFeed(beta.id);
    const history = await library.listPosts({ opened: true }, 10);
    expect(history.map((post) => [post.title, post.lastOpenedAt])).toEqual([
      ["Fresh news", clock.time],
      ["100% real", clock.time - 1000],
    ]);
  });

  it("refuses to delete history", async () => {
    const [post] = await library.listPosts({}, 1);
    await library.recordOpened(post!.id);
    await expect(database.batch([{ sql: "DELETE FROM event" }])).rejects.toThrow("append-only");
    expect(await database.query({ sql: "SELECT post_id, kind FROM event" })).toEqual([[post!.id, "opened"]]);
  });
});
