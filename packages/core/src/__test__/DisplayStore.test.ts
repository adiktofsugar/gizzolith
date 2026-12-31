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
  content: null,
  tags: [],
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
  const saveReadPercent = vi.fn();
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
      { saveReadPercent, resetReadPercent } as unknown as PostEditor,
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

  it("starts from how much was read before, saving only when that grows", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 60 });
    await store.open(7, 1);
    store.recordRead(0.3);
    await store.saveReadPercent();
    expect(store.readPercent).toBe(60);
    expect(saveReadPercent).not.toHaveBeenCalled();

    store.recordRead(0.8);
    store.recordRead(0.7);
    await store.saveReadPercent();
    await store.saveReadPercent();
    expect(saveReadPercent).toHaveBeenCalledExactlyOnceWith(1, 80);
  });

  it("starts over after a reset, saving less than before", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 60 });
    await store.open(7, 1);
    store.recordRead(1);
    await store.resetReadPercent();
    expect(resetReadPercent).toHaveBeenCalledWith(1);
    expect(store.readPercent).toBe(0);
    store.recordRead(0.2);
    await store.saveReadPercent();
    expect(saveReadPercent).toHaveBeenLastCalledWith(1, 20);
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
