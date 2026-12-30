import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSharedText } from "../../test-support/FakeSharedText.ts";
import { AddFeedStore } from "../AddFeedStore.ts";
import { AsyncState } from "../AsyncState.ts";
import type { FeedStore } from "../FeedStore.ts";

describe("AddFeedStore", () => {
  const find = vi.fn(async (address: string) => ({ title: address }));
  let shared: FakeSharedText;
  let store: AddFeedStore;

  beforeEach(() => {
    find.mockClear();
    shared = new FakeSharedText();
    const asyncStates = { addFeed: new AsyncState(), importOpml: new AsyncState() };
    const addFeed = (address: string) => asyncStates.addFeed.run(() => find(address));
    store = new AddFeedStore({ asyncStates, addFeed } as unknown as FeedStore, shared);
  });

  it("opens to add what was shared before it started, and while it's running", async () => {
    shared.share("A title https://a.example/post");
    await store.startReceiving();
    expect(store).toMatchObject({ isOpen: true, address: "", addedMessage: "Added https://a.example/post" });

    store.close();
    shared.share("b.example");
    await vi.waitFor(() => expect(store).toMatchObject({ isOpen: true, addedMessage: "Added b.example" }));
  });

  it("stays closed when nothing was shared", async () => {
    await store.startReceiving();
    expect(store.isOpen).toBe(false);
  });

  it("opens to show why sharing failed", async () => {
    vi.spyOn(shared, "take").mockRejectedValue(new Error("Lost it"));
    await store.startReceiving();
    expect(store).toMatchObject({ isOpen: true, error: new Error("Lost it") });
  });

  it("keeps an address typed while another is being added", async () => {
    store.setAddress("a.example");
    const adding = store.add();
    store.setAddress("b.example");
    await adding;
    expect(store).toMatchObject({ address: "b.example", addedMessage: "Added a.example" });
  });

  it("keeps a result that arrives after closing until the next time it's closed", async () => {
    store.setAddress("a.example");
    const adding = store.add();
    store.close();
    await adding;
    store.open();
    expect(store.addedMessage).toBe("Added a.example");
    store.close();
    expect(store.addedMessage).toBeNull();
  });
});
