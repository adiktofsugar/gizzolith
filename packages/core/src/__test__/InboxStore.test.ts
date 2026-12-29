import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import { InboxStore } from "../InboxStore.ts";
import { Library } from "../Library.ts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe("InboxStore", () => {
  let clock: FakeClock;
  let library: Library;
  let inbox: InboxStore;

  beforeEach(async () => {
    const databases = await MigratedDatabases.create();
    clock = new FakeClock();
    library = new Library(databases.library, clock);
    inbox = new InboxStore(library, clock);

    const feed = await library.subscribe({ url: "https://a.example/feed", title: "Alpha", siteUrl: null });
    const recent = Array.from({ length: 12 }, (_, index) =>
      samplePost(`Recent ${index}`, { publishedAt: clock.time - index * HOUR_MS }),
    );
    const older = samplePost("Older", { publishedAt: clock.time - 20 * DAY_MS });
    const ancient = samplePost("Ancient", { publishedAt: clock.time - 200 * DAY_MS });
    const posts = [...recent, older, ancient];
    await library.saveFetchedFeed(feed.id, sampleFeed("Alpha", posts), { etag: null, lastModified: null });
    for (const post of await library.listPosts({}, 100)) await makeReady(post.id);
    await inbox.load();
  });

  async function makeReady(postId: number): Promise<void> {
    await library.saveReadyContent(postId, { source: "feed", wordCount: 5, isChosen: false });
  }

  async function prioritizeInbox(): Promise<void> {
    for (const post of inbox.posts) await library.setPriority(post.id, "high");
    await inbox.load();
  }

  it("asks for the ten newest posts, without refilling as they're prioritized", async () => {
    expect(inbox.posts).toHaveLength(10);
    expect(inbox.posts[0]?.title).toBe("Recent 0");

    const [first] = inbox.posts;
    await library.setPriority(first!.id, "high");
    await inbox.load();
    expect(inbox.posts).toHaveLength(9);

    await library.setPriority(first!.id, "low");
    await inbox.load();
    expect(inbox.posts).toHaveLength(9);
  });

  it("keeps a post that was only opened, and drops one that's done without refilling", async () => {
    const [first] = inbox.posts;
    await library.recordOpened(first!.id);
    await inbox.load();
    expect(inbox.posts[0]?.id).toBe(first!.id);

    await library.markDone(first!.id);
    await inbox.load();
    expect(inbox.posts).toHaveLength(9);
    expect(inbox.posts[0]?.title).toBe("Recent 1");
  });

  it("leaves out posts without content, and picks them up once they're ready", async () => {
    const [pending, failed] = inbox.posts;
    await library.forgetContent(pending!.id);
    await library.saveContentFailure(failed!.id, { problem: "Gone", choice: null, isWorthRetrying: false }, false);
    await inbox.load();
    expect(inbox.posts[0]?.title).toBe("Recent 2");
    expect([inbox.pendingCount, inbox.failedCount]).toEqual([1, 1]);

    await makeReady(pending!.id);
    await inbox.load();
    expect(inbox.posts[0]?.title).toBe("Recent 0");
    expect(inbox.pendingCount).toBe(0);
  });

  it("doesn't wait for more posts once enough are prioritized for today", async () => {
    const [last] = await library.listPosts({ text: "Recent 11" }, 1);
    await library.forgetContent(last!.id);
    await prioritizeInbox();
    expect(inbox.pendingCount).toBe(0);
    expect(inbox.extraSessions.find(({ source }) => source === "week")?.posts).toHaveLength(1);
  });

  it("offers more once clear, by age and at random", async () => {
    expect(inbox.extraSessions).toEqual([]);
    await prioritizeInbox();
    expect(inbox.posts).toEqual([]);
    const offered = inbox.extraSessions.map(({ source, posts }) => [source, posts.length]);
    expect(offered).toEqual([["week", 2], ["month", 1], ["random", 4]]);
  });

  it("asks for what's left of the week the next day", async () => {
    await prioritizeInbox();
    clock.time += DAY_MS;
    await inbox.load();
    expect(inbox.posts.map((post) => post.title)).toEqual(["Recent 10", "Recent 11"]);
  });

  it("counts older posts prioritized today toward the limit", async () => {
    const older = await library.listPosts({ before: clock.time - 7 * DAY_MS }, 10);
    for (const post of older) await library.setPriority(post.id, "high");
    await inbox.load();
    expect(inbox.posts).toHaveLength(8);
  });
});
