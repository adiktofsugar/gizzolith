import { beforeEach, describe, expect, it, vi } from "vitest";
import { LabelingStore } from "../LabelingStore.ts";
import type { Library, Post } from "../Library.ts";

describe("LabelingStore", () => {
  const setExcitement = vi.fn();
  let store: LabelingStore;

  beforeEach(() => {
    vi.resetAllMocks();
    store = new LabelingStore({ setExcitement } as unknown as Library);
    store.start([{ id: 1 } as Post, { id: 2 } as Post], { address: "/posts" });
  });

  it("saves a choice and shows the next post, until none are left", async () => {
    await store.choose("high");
    expect(setExcitement).toHaveBeenLastCalledWith(1, "high");
    expect(store.post?.id).toBe(2);
    await store.choose("low");
    await store.choose("low");
    expect(setExcitement).toHaveBeenCalledTimes(2);
    expect(store.post).toBeNull();
  });

  it("skips without saving", () => {
    store.skip();
    expect(store.post?.id).toBe(2);
    expect(setExcitement).not.toHaveBeenCalled();
  });

  it("stays on the post when saving fails", async () => {
    setExcitement.mockRejectedValueOnce(new Error("offline"));
    await expect(store.choose("high")).rejects.toThrow("offline");
    expect(store.post?.id).toBe(1);
    await store.choose("high");
    expect(store.post?.id).toBe(2);
  });

  it("ignores keys while saving", async () => {
    let finishSaving = () => {};
    setExcitement.mockReturnValue(new Promise<void>((resolve) => (finishSaving = resolve)));
    const saving = store.choose("high");
    store.skip();
    await store.choose("low");
    finishSaving();
    await saving;
    expect(store.post?.id).toBe(2);
    expect(setExcitement).toHaveBeenCalledOnce();
  });
});
