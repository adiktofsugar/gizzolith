import { beforeEach, describe, expect, it, vi } from "vitest";
import { PrioritizingStore } from "../PrioritizingStore.ts";
import type { Library, Post } from "../Library.ts";

describe("PrioritizingStore", () => {
  const setPriority = vi.fn();
  const saveLastPrioritized = vi.fn();
  let store: PrioritizingStore;

  beforeEach(() => {
    vi.resetAllMocks();
    store = new PrioritizingStore({ setPriority, saveLastPrioritized } as unknown as Library);
    store.start([{ id: 1 } as Post, { id: 2 } as Post]);
  });

  it("saves a choice and shows the next post, until none are left", async () => {
    await store.choose("high");
    expect(setPriority).toHaveBeenLastCalledWith(1, "high");
    expect(store.post?.id).toBe(2);
    await store.choose("low");
    await store.choose("low");
    expect(setPriority).toHaveBeenCalledTimes(2);
    expect(store.post).toBeNull();
  });

  it("records that a batch was finished, but not when stopping partway", async () => {
    await store.choose("high");
    expect(saveLastPrioritized).not.toHaveBeenCalled();
    await store.choose("low");
    expect(saveLastPrioritized).toHaveBeenCalledOnce();
  });

  it("stays on the post when saving fails", async () => {
    setPriority.mockRejectedValueOnce(new Error("offline"));
    await store.choose("high");
    expect(store.asyncStates.choose.error).toEqual(new Error("offline"));
    expect(store.post?.id).toBe(1);
    await store.choose("high");
    expect(store.asyncStates.choose.error).toBeNull();
    expect(store.post?.id).toBe(2);
  });

  it("ignores keys while saving", async () => {
    let finishSaving = () => {};
    setPriority.mockReturnValue(new Promise<void>((resolve) => (finishSaving = resolve)));
    const saving = store.choose("high");
    await store.choose("low");
    finishSaving();
    await saving;
    expect(store.post?.id).toBe(2);
    expect(setPriority).toHaveBeenCalledOnce();
  });
});
