import { observable, runInAction } from "mobx";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentQueue } from "../ContentQueue.ts";
import type { ContentReader } from "../ContentReader.ts";
import { DisplayStore } from "../DisplayStore.ts";
import type { ImageAddresses } from "../ImageAddresses.ts";
import type { Library, PostDetails } from "../Library.ts";
import type { LoadedContent, MainContent } from "../MainContent.ts";
import type { ContentState } from "../post-content.ts";
import type { PostEditor } from "../PostEditor.ts";

const POST: PostDetails = {
  id: 1,
  feedId: 7,
  feedTitle: "Alpha",
  feedUrl: "https://a.example/feed",
  guid: "one",
  url: "https://a.example/one",
  title: "Hello",
  author: null,
  date: 0,
  priority: null,
  lastOpenedAt: null,
  doneAt: null,
  readPercent: null,
  lastPercent: null,
  content: null,
  savedIn: [],
};
const PENDING: ContentState = { status: "pending", source: null, wordCount: null, problem: null };
const READY: ContentState = { status: "ready", source: "site", wordCount: 5, problem: null };
const FAILED: ContentState = { status: "failed", source: null, wordCount: null, problem: "Gone" };
const LOADED: LoadedContent = { kind: "html", html: "<p>Text</p>", images: new Map(), hasMissingImages: false };
const BODY = { kind: "html", html: "<p>Text</p>" };
const EMPTY = { kind: "html", html: "" };

describe("DisplayStore", () => {
  const findPost = vi.fn();
  const recordOpened = vi.fn();
  const load = vi.fn();
  const findSources = vi.fn();
  const prepareNow = vi.fn();
  const saveImages = vi.fn();
  const useSource = vi.fn();
  const retry = vi.fn();
  const recalculate = vi.fn();
  const saveProgress = vi.fn();
  const resetReadPercent = vi.fn();
  const showSavedImages = vi.fn();
  const createAddresses = vi.fn();
  const release = vi.fn();
  const state = observable.box(READY, { deep: false });
  let store: DisplayStore;

  function setState(next: ContentState): void {
    runInAction(() => state.set(next));
  }

  beforeEach(() => {
    vi.resetAllMocks();
    setState(READY);
    findPost.mockResolvedValue(POST);
    findSources.mockResolvedValue(["feed", "site"]);
    load.mockResolvedValue(LOADED);
    showSavedImages.mockImplementation((html: string) => html);
    createAddresses.mockReturnValue(new Map());
    store = new DisplayStore(
      { findPost, recordOpened } as unknown as Library,
      { stateOf: () => state.get(), prepareNow, saveImages, useSource, retry, recalculate } as unknown as ContentQueue,
      { load, findSources } as unknown as MainContent,
      { saveProgress, resetReadPercent } as unknown as PostEditor,
      { showSavedImages } as unknown as ContentReader,
      { create: createAddresses, release } as unknown as ImageAddresses,
    );
  });

  it("shows saved content without preparing it, and records that once", async () => {
    await Promise.all([store.open(7, 1), store.open(7, 1)]);
    await store.open(7, 1);
    expect(store.content).toEqual(BODY);
    expect(load).toHaveBeenCalledExactlyOnceWith(POST, "site");
    expect(prepareNow).not.toHaveBeenCalled();
    expect(recordOpened).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("shows progress for a post that isn't ready, then its content", async () => {
    setState(PENDING);
    const prepared = Promise.withResolvers<void>();
    prepareNow.mockReturnValue(prepared.promise);
    const opening = store.open(7, 1);
    await vi.waitFor(() => expect(prepareNow).toHaveBeenCalledOnce());
    expect(store.isLoaded).toBe(true);
    expect([store.content, store.state?.status]).toEqual([null, "pending"]);

    setState(READY);
    prepared.resolve();
    await opening;
    expect(store.content).toEqual(BODY);
  });

  it("doesn't count a post as opened when its content arrives after leaving", async () => {
    setState(PENDING);
    prepareNow.mockImplementation(async () => {
      store.leave();
      setState(READY);
    });
    await store.open(7, 1);
    expect(recordOpened).not.toHaveBeenCalled();
  });

  it("shows a failure as it is, until trying again works", async () => {
    setState(FAILED);
    await store.open(7, 1);
    expect(prepareNow).not.toHaveBeenCalled();
    expect(store.content).toBeNull();
    expect(recordOpened).not.toHaveBeenCalled();

    retry.mockImplementation(async () => setState(READY));
    await store.retry();
    expect(store.content).toEqual(BODY);
    expect(recordOpened).toHaveBeenCalledOnce();
  });

  it("saves missing images for next time, without waiting for them", async () => {
    await store.open(7, 1);
    expect(saveImages).not.toHaveBeenCalled();

    load.mockResolvedValue({ ...LOADED, hasMissingImages: true });
    saveImages.mockReturnValue(new Promise(() => {}));
    await store.retry();
    expect(store.content).toMatchObject({ html: "<p>Text</p>" });
    expect(saveImages).toHaveBeenCalledExactlyOnceWith(POST, "site");
  });

  it("shows saved images until it's left or its content is replaced, and can then open again", async () => {
    const [first, second, third] = ["blob:1", "blob:2", "blob:3"].map((address) => new Map([["https://a.example/1.png", address]]));
    createAddresses.mockReturnValueOnce(first).mockReturnValueOnce(second).mockReturnValueOnce(third);
    showSavedImages.mockReturnValue("<p>With images</p>");
    await store.open(7, 1);
    expect(showSavedImages).toHaveBeenCalledWith("<p>Text</p>", first);
    expect(store.content).toEqual({ kind: "html", html: "<p>With images</p>" });
    expect(release).not.toHaveBeenCalledWith(first);

    await store.retry();
    expect(release).toHaveBeenCalledWith(first);
    expect(release).not.toHaveBeenCalledWith(second);
    store.leave();
    expect(release).toHaveBeenCalledWith(second);
    expect(store.content).toBeNull();

    await store.open(7, 1);
    expect(store.content).toEqual({ kind: "html", html: "<p>With images</p>" });
    expect(release).not.toHaveBeenCalledWith(third);
    expect(recordOpened).toHaveBeenCalledOnce();
  });

  it("downloads content again after it was removed to save space", async () => {
    load.mockResolvedValueOnce(null);
    await store.open(7, 1);
    expect(prepareNow).toHaveBeenCalledOnce();
    expect(store.content).toEqual(BODY);
  });

  it("shows a post as empty, without preparing it each time, when its feed had nothing", async () => {
    setState({ ...READY, source: "feed", wordCount: 0 });
    load.mockResolvedValue(null);
    await store.open(7, 1);
    expect(prepareNow).not.toHaveBeenCalled();
    expect(store.content).toEqual(EMPTY);
  });

  it("shows a post as empty once its feed content was deleted and its site has nothing either", async () => {
    setState({ ...READY, source: "feed" });
    load.mockResolvedValue(null);
    prepareNow.mockImplementation(async () => setState({ ...READY, source: "feed", wordCount: 0 }));
    await store.open(7, 1);
    expect(prepareNow).toHaveBeenCalledOnce();
    expect(store.content).toEqual(EMPTY);
  });

  it("switches to the other version, and decides again", async () => {
    await store.open(7, 1);
    useSource.mockImplementation(async () => setState({ ...READY, source: "feed" }));
    await store.useSource("feed");
    expect(useSource).toHaveBeenCalledWith(POST, "feed");
    expect(load).toHaveBeenLastCalledWith(POST, "feed");

    recalculate.mockImplementation(async () => {
      expect(store.content).toBeNull();
      setState(READY);
    });
    await store.recalculate();
    expect(load).toHaveBeenLastCalledWith(POST, "site");
    expect(recordOpened).toHaveBeenCalledOnce();
  });

  it("saves the furthest point and the current place separately, and only when they change", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 60, lastPercent: 60 });
    await store.open(7, 1);
    await store.saveProgress();
    expect(saveProgress).not.toHaveBeenCalled();

    store.stopReturning();
    store.recordRead(0.8, false);
    store.recordRead(0.305, false);
    await store.saveProgress();
    await store.saveProgress();
    expect(store.readPercent).toBe(80);
    expect(saveProgress).toHaveBeenCalledExactlyOnceWith(1, { furthestPercent: 80, lastPercent: 30.5 });
  });

  it("returns to where the post was left, which doesn't count as reading", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 45, lastPercent: 45 });
    await store.open(7, 1);
    expect(store.returnFraction).toBe(0.45);
    store.recordRead(0.7, false);
    expect(store.readPercent).toBe(45);
    expect(store.lastPercent).toBe(45);
    store.stopReturning();
    store.recordRead(0.7, false);
    expect(store.readPercent).toBe(70);
  });

  it("doesn't return anywhere in a post that's new to the reader", async () => {
    await store.open(7, 1);
    expect(store.returnFraction).toBeNull();
    store.recordRead(0.2, true);
    expect(store.readPercent).toBe(20);
  });

  it("offers to skip to the furthest point until the reader scrolls or goes there", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 80, lastPercent: 30 });
    await store.open(7, 1);
    expect(store.skippablePercent).toBe(80);
    store.stopReturning();
    expect(store.skippablePercent).toBeNull();

    store.leave();
    await store.open(7, 1);
    store.skipToFurthest();
    expect(store.skippablePercent).toBeNull();
    expect(store.returnFraction).toBe(0.8);
    await store.saveProgress();
    expect(saveProgress).toHaveBeenCalledExactlyOnceWith(1, { furthestPercent: 80, lastPercent: 80 });
  });

  it("doesn't offer to skip a short way", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 80, lastPercent: 75 });
    await store.open(7, 1);
    expect(store.skippablePercent).toBeNull();
  });

  it("keeps a place for content that failed at first, but not when switching versions", async () => {
    setState(FAILED);
    findPost.mockResolvedValue({ ...POST, readPercent: 80, lastPercent: 60 });
    await store.open(7, 1);
    expect(store.skippablePercent).toBeNull();
    retry.mockImplementation(async () => setState(READY));
    await store.retry();
    expect(store.content).toEqual(BODY);
    expect(store.returnFraction).toBe(0.6);
    expect(store.skippablePercent).toBe(80);
    await store.useSource("feed");
    expect(store.returnFraction).toBeNull();
  });

  it("doesn't save old progress over a reset that's under way", async () => {
    await store.open(7, 1);
    store.recordRead(1, false);
    const reset = Promise.withResolvers<void>();
    resetReadPercent.mockReturnValue(reset.promise);
    const resetting = store.resetReadPercent();
    await store.saveProgress();
    reset.resolve();
    await resetting;
    await store.saveProgress();
    expect(saveProgress).not.toHaveBeenCalled();
  });

  it.each(["finished", "failed"])("resets only once a save that's under way has %s", async (ending) => {
    await store.open(7, 1);
    store.recordRead(1, false);
    const save = Promise.withResolvers<void>();
    saveProgress.mockReturnValue(save.promise);
    const saving = store.saveProgress();
    const resetting = store.resetReadPercent();
    await new Promise((resolve) => setTimeout(resolve));
    expect(resetReadPercent).not.toHaveBeenCalled();
    if (ending === "finished") save.resolve();
    else save.reject(new Error("Disk error"));
    await Promise.all([saving, resetting]);
    expect(resetReadPercent).toHaveBeenCalledOnce();
    expect(store.readPercent).toBe(0);
  });

  it("starts over after a reset, saving less than before", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 60, lastPercent: 60 });
    await store.open(7, 1);
    await store.resetReadPercent();
    expect(resetReadPercent).toHaveBeenCalledWith(1);
    expect(store.readPercent).toBe(0);
    expect(store.returnFraction).toBeNull();

    store.recordRead(0.1, true);
    await store.saveProgress();
    expect(store.readPercent).toBe(0);
    expect(saveProgress).not.toHaveBeenCalled();

    store.recordRead(0.2, false);
    await store.saveProgress();
    expect(saveProgress).toHaveBeenLastCalledWith(1, { furthestPercent: 20, lastPercent: 20 });
  });

  it("doesn't take a failed lookup for a missing post, and can open it again", async () => {
    findPost.mockRejectedValueOnce(new Error("offline"));
    await store.open(7, 1);
    expect(store.asyncStates.open.error).toEqual(new Error("offline"));
    expect(store.isLoaded).toBe(false);
    await store.open(7, 1);
    expect(store.asyncStates.open.error).toBeNull();
    expect(store.content).toEqual(BODY);
  });

  it("records nothing for a post that doesn't exist", async () => {
    findPost.mockResolvedValue(null);
    await store.open(7, 1);
    expect(store.isLoaded).toBe(true);
    expect(recordOpened).not.toHaveBeenCalled();
  });
});
