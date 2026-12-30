import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentCache } from "../ContentCache.ts";
import { ContentQueue } from "../ContentQueue.ts";
import type { Library, UnpreparedPost } from "../Library.ts";
import type { MainContent, PostSource, PreparationOptions } from "../MainContent.ts";
import type { PreparationStage, SavedContent } from "../post-content.ts";

const READY: SavedContent = { status: "ready", source: "site", wordCount: 5, problem: null };
const FAILED: SavedContent = { status: "failed", source: null, wordCount: null, problem: "Gone" };

function unprepared(id: number, site = `site${id}.example`, isReady = false): UnpreparedPost {
  return { id, feedUrl: "https://a.example/feed", guid: String(id), url: `https://${site}/${id}`, date: id, isReady, imageSource: null };
}

interface Preparation {
  id: number;
  options: PreparationOptions;
  finish: (content: SavedContent) => void;
  fail: (error: Error) => void;
  report: (stage: PreparationStage) => void;
}

describe("ContentQueue", () => {
  const listUnprepared = vi.fn();
  const isOverLimit = vi.fn();
  const evict = vi.fn();
  const forget = vi.fn();
  const saveImages = vi.fn();
  const markUsed = vi.fn();
  /** Every preparation so far, in order. */
  let started: Preparation[];
  let queue: ContentQueue;

  beforeEach(() => {
    vi.resetAllMocks();
    started = [];
    isOverLimit.mockResolvedValue(false);
    const prepare = (post: PostSource, options: PreparationOptions, report: (stage: PreparationStage) => void) => {
      const { promise, resolve, reject } = Promise.withResolvers<SavedContent>();
      started.push({ id: post.id, options, finish: resolve, fail: reject, report });
      return promise;
    };
    queue = new ContentQueue(
      { listUnprepared, listDonePosts: async () => [] } as unknown as Library,
      { prepare, forget, saveImages } as unknown as MainContent,
      { isOverLimit, evict, markUsed } as unknown as ContentCache,
    );
  });

  function startedIds(): number[] {
    return started.map(({ id }) => id);
  }

  function statusOf(id: number): string {
    return queue.stateOf({ id, content: null }).status;
  }

  async function start(posts: UnpreparedPost[]): Promise<void> {
    listUnprepared.mockResolvedValue(posts);
    await queue.start({ retryFailed: false });
  }

  it("prepares four posts at a time, going on after a failure", async () => {
    await start([1, 2, 3, 4, 5, 6].map((id) => unprepared(id)));
    expect(startedIds()).toEqual([1, 2, 3, 4]);
    expect(statusOf(5)).toBe("pending");
    started[0]!.report("downloading");
    expect(statusOf(1)).toBe("downloading");

    started[0]!.finish(FAILED);
    started[1]!.fail(new Error("The disk is full"));
    await vi.waitFor(() => expect(startedIds()).toEqual([1, 2, 3, 4, 5, 6]));
    expect(queue.stateOf({ id: 1, content: null })).toEqual(FAILED);
    expect(queue.stateOf({ id: 2, content: null })).toMatchObject({ status: "failed", problem: "The disk is full" });
    expect(queue.finishedCount).toBe(2);
  });

  it("still has a post ready when freeing space fails, and keeps that error until it works", async () => {
    isOverLimit.mockRejectedValueOnce(new Error("The disk is full"));
    const preparing = queue.prepareNow(unprepared(1));
    started[0]!.finish(READY);
    await preparing;
    expect(statusOf(1)).toBe("ready");
    expect(queue.asyncStates.freeSpace.error).toEqual(new Error("The disk is full"));

    await queue.freeSpace();
    expect(queue.asyncStates.freeSpace.error).toBeNull();
  });

  it("makes one request at a time to each site", async () => {
    await start([unprepared(1, "a.example"), unprepared(2, "a.example"), unprepared(3, "b.example")]);
    expect(startedIds()).toEqual([1, 3]);
    started[0]!.finish(READY);
    await vi.waitFor(() => expect(startedIds()).toEqual([1, 3, 2]));
  });

  it("moves posts in view ahead, and starts an opened one at once", async () => {
    await start([1, 2, 3, 4, 5, 6, 7].map((id) => unprepared(id)));
    queue.moveToFront([{ id: 7 }]);
    void queue.prepareNow(unprepared(6));
    expect(startedIds()).toEqual([1, 2, 3, 4, 6]);
    started[0]!.finish(READY);
    started[1]!.finish(READY);
    await vi.waitFor(() => expect(startedIds()).toEqual([1, 2, 3, 4, 6, 7]));
  });

  it("waits for a post that's already being prepared, instead of starting over", async () => {
    await start([unprepared(1)]);
    const opened = queue.prepareNow(unprepared(1));
    started[0]!.finish(READY);
    await opened;
    expect(startedIds()).toEqual([1]);
    expect(statusOf(1)).toBe("ready");
  });

  it("keeps showing an edited post as ready meanwhile", async () => {
    await start([unprepared(1, "a.example", true)]);
    started[0]!.report("downloading");
    expect(queue.stateOf({ id: 1, content: READY })).toEqual(READY);
    expect(started[0]!.options.keepOnFailure).toBe(true);
    started[0]!.finish({ ...READY, wordCount: 9 });
    await vi.waitFor(() => expect(queue.stateOf({ id: 1, content: READY }).wordCount).toBe(9));
  });

  it("forgets a post before deciding again", async () => {
    const recalculating = queue.recalculate(unprepared(1));
    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(forget).toHaveBeenCalledOnce();
    expect(statusOf(1)).toBe("pending");
    started[0]!.finish(READY);
    await recalculating;
  });

  it("saves only the images of posts that have the rest, after preparing the others", async () => {
    const onlyImages: UnpreparedPost = { ...unprepared(9, "a.example", true), imageSource: "feed" };
    await start([onlyImages]);
    expect(saveImages).toHaveBeenCalledExactlyOnceWith(onlyImages, "feed");
    await vi.waitFor(() => expect(queue.finishedCount).toBe(1));

    saveImages.mockClear();
    await start([onlyImages, ...[1, 2, 3, 4].map((id) => unprepared(id))]);
    expect(startedIds()).toEqual([1, 2, 3, 4]);
    expect(saveImages).not.toHaveBeenCalled();
    started[0]!.finish(READY);
    await vi.waitFor(() => expect(saveImages).toHaveBeenCalledOnce());
  });

  it("leaves a post as it is when its images can't be saved", async () => {
    saveImages.mockRejectedValue(new Error("The disk is full"));
    await queue.saveImages(unprepared(1), "site");
    expect(queue.stateOf({ id: 1, content: READY })).toEqual(READY);
  });

  it("counts an opened post as used before making room, but not one prepared in the background", async () => {
    isOverLimit.mockResolvedValue(true);
    await start([unprepared(1)]);
    started[0]!.finish(READY);
    await vi.waitFor(() => expect(evict).toHaveBeenCalledOnce());
    expect(markUsed).not.toHaveBeenCalled();

    const opened = queue.prepareNow(unprepared(2));
    started[1]!.finish(READY);
    await opened;
    expect(markUsed.mock.invocationCallOrder[0]).toBeLessThan(evict.mock.invocationCallOrder[1]!);
  });

  it("makes room once the content takes up too much", async () => {
    isOverLimit.mockResolvedValue(true);
    const preparing = queue.prepareNow(unprepared(1));
    await vi.waitFor(() => expect(started).toHaveLength(1));
    started[0]!.finish(READY);
    await preparing;
    expect(evict).toHaveBeenCalledOnce();
  });
});
