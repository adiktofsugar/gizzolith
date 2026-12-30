import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { resultOf } from "../../test-support/result-of.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import { InboxStore } from "../InboxStore.ts";
import { Library } from "../Library.ts";
import { PrioritizingStore } from "../PrioritizingStore.ts";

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
    await library.saveReadyContent(postId, { source: "feed", wordCount: 5, isChosen: false, hasImages: true });
  }

  async function pickTitles(): Promise<string[]> {
    const batch = await resultOf(inbox.pickBatch());
    return batch.map((post) => post.title);
  }

  async function prioritizeBatch(): Promise<void> {
    const prioritizing = new PrioritizingStore(library);
    prioritizing.start(await resultOf(inbox.pickBatch()));
    while (prioritizing.post) await prioritizing.choose("high");
    await inbox.load();
  }

  it("has every recent post, handing out the ten newest at a time until none are left", async () => {
    expect([inbox.waitingCount, inbox.batchSize]).toEqual([12, 10]);
    const titles = await pickTitles();
    expect(titles).toHaveLength(10);
    expect(titles[0]).toBe("Recent 0");

    await prioritizeBatch();
    expect([inbox.waitingCount, inbox.batchSize]).toEqual([2, 2]);
    expect(await pickTitles()).toEqual(["Recent 10", "Recent 11"]);
    await prioritizeBatch();
    expect(inbox.waitingCount).toBe(0);
  });

  it("keeps a post that was only opened, drops one that's done, and takes back one whose priority was cleared", async () => {
    const [first, second] = await resultOf(inbox.pickBatch());
    await library.recordOpened(first!.id);
    await library.markDone(second!.id);
    expect((await pickTitles()).slice(0, 2)).toEqual(["Recent 0", "Recent 2"]);

    await library.setPriority(first!.id, "low");
    expect((await pickTitles())[0]).toBe("Recent 2");
    await library.clearPriorities([first!.id]);
    expect((await pickTitles())[0]).toBe("Recent 0");
  });

  it("leaves out posts without content, and picks them up once they're ready", async () => {
    const [pending, failed] = await resultOf(inbox.pickBatch());
    await library.forgetContent(pending!.id);
    await library.saveContentFailure(failed!.id, { problem: "Gone", choice: null, isWorthRetrying: false }, false);
    await inbox.load();
    expect((await pickTitles())[0]).toBe("Recent 2");
    expect([inbox.waitingCount, inbox.pendingCount, inbox.failedCount]).toEqual([10, 1, 1]);

    await makeReady(pending!.id);
    await inbox.load();
    expect([inbox.waitingCount, inbox.pendingCount]).toEqual([11, 0]);
  });

  it("covers another range when asked, including the whole of its last day", async () => {
    await inbox.setRange({ kind: "last", days: 30 });
    expect(inbox.waitingCount).toBe(13);
    await inbox.setRange({ kind: "all" });
    expect(inbox.waitingCount).toBe(14);

    const [older] = await library.listPosts({ text: "Older" }, 1);
    const published = new Date(older!.date);
    const pad = (part: number) => String(part).padStart(2, "0");
    const day = `${published.getFullYear()}-${pad(published.getMonth() + 1)}-${pad(published.getDate())}`;
    await inbox.setRange({ kind: "dates", from: day, to: day });
    expect(await pickTitles()).toEqual(["Older"]);
  });

  it("asks prominently until a batch is finished, then again the next day", async () => {
    expect(inbox.isPromptBig).toBe(true);
    const [first] = await resultOf(inbox.pickBatch());
    await library.setPriority(first!.id, "high");
    await inbox.load();
    expect(inbox.isPromptBig).toBe(true);

    await prioritizeBatch();
    expect([inbox.isPromptBig, inbox.lastPrioritizedAt]).toEqual([false, clock.time]);

    const midnight = new Date(clock.time).setHours(24, 0, 0, 0);
    clock.time = midnight - 1;
    await inbox.loadIfNewDay();
    expect(inbox.isPromptBig).toBe(false);
    clock.time = midnight;
    await inbox.loadIfNewDay();
    expect(inbox.isPromptBig).toBe(true);
  });

  it("asks prominently again once the marker is cleared, keeping priorities", async () => {
    await prioritizeBatch();
    await inbox.clearLastPrioritized();
    expect([inbox.isPromptBig, inbox.lastPrioritizedAt]).toEqual([true, null]);
    expect(await library.countPosts({ priority: "high" })).toBe(10);
  });
});
