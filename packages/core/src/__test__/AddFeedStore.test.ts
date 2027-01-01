import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSharedText } from "../../test-support/FakeSharedText.ts";
import { AddFeedStore } from "../AddFeedStore.ts";
import { AsyncState } from "../AsyncState.ts";
import { FeedNotFoundError } from "../FeedFetcher.ts";
import type { FeedSearch, FoundFeed } from "../FeedSearch.ts";
import type { FeedStore } from "../FeedStore.ts";

function foundFeed(title: string): FoundFeed {
  return { url: `https://${title}.example/feed`, title, siteUrl: null, description: null, subscriberCount: null };
}

describe("AddFeedStore", () => {
  const search = vi.fn<FeedSearch["search"]>();
  const find = vi.fn(async (address: string) => ({ title: address }));
  let shared: FakeSharedText;
  let store: AddFeedStore;

  beforeEach(() => {
    find.mockClear();
    search.mockReset();
    shared = new FakeSharedText();
    const asyncStates = { addFeed: new AsyncState(), importOpml: new AsyncState() };
    const addFeed = (address: string) => asyncStates.addFeed.run(() => find(address));
    store = new AddFeedStore({ asyncStates, addFeed, feeds: [{ url: "https://old.example/feed" }] } as unknown as FeedStore, shared, {
      search,
    } as unknown as FeedSearch);
  });

  it("opens to add what was shared before it started, and while it's running", async () => {
    shared.share("A title https://a.example/post");
    await store.startReceiving();
    expect(store).toMatchObject({ isOpen: true, address: "", addedMessage: "Added https://a.example/post" });

    store.close();
    shared.share("b.example");
    await vi.waitFor(() => expect(store).toMatchObject({ isOpen: true, addedMessage: "Added b.example" }));
  });

  it("doesn't search for shared text", async () => {
    shared.share("something private");
    await store.startReceiving();
    expect(find).toHaveBeenCalledExactlyOnceWith("something private");
    expect(search).not.toHaveBeenCalled();
  });

  it.each(["julia evans", "woodworking"])("searches for %s right away, and adds an address", async (query) => {
    search.mockResolvedValue([foundFeed("a")]);
    store.setAddress(` ${query} `);
    await store.submit();
    expect(search).toHaveBeenCalledExactlyOnceWith(query, "feedly");
    expect(store.searchResults).toEqual({ query, feeds: [foundFeed("a")] });
    expect(find).not.toHaveBeenCalled();

    store.setAddress("b.example");
    await store.submit();
    expect(find).toHaveBeenCalledExactlyOnceWith("b.example");
    expect(store.searchResults).toBeNull();
  });

  it("searches for what turns out not to be an address", async () => {
    const input = "node.js";
    const addressError = new FeedNotFoundError("No such site");
    find.mockRejectedValueOnce(addressError);
    search.mockResolvedValue([foundFeed("a")]);
    store.setAddress(input);
    await store.submit();
    expect(find).toHaveBeenCalledExactlyOnceWith(input);
    expect(search).toHaveBeenCalledExactlyOnceWith(input, "feedly");
    expect(store).toMatchObject({ searchResults: { query: input }, error: null, addressError });
    store.close();
    expect(store.addressError).toBeNull();
  });

  it.each([
    ["https://a.example/private", new FeedNotFoundError("No feed")],
    ["a.example", new Error("You already have A")],
  ])("doesn't search for %s after: %s", async (input, error) => {
    find.mockRejectedValueOnce(error);
    store.setAddress(input);
    await store.submit();
    expect(search).not.toHaveBeenCalled();
    expect(store.error).toBe(error);
  });

  it("repeats a search in another source, even if it failed, but not after closing", async () => {
    search.mockRejectedValueOnce(new Error("Feedly is down"));
    store.setAddress("some letters");
    await store.submit();
    expect(store.error).toEqual(new Error("Feedly is down"));

    search.mockResolvedValue([foundFeed("a")]);
    store.setAddress("something else");
    await store.setSource("small-web");
    expect(search).toHaveBeenLastCalledWith("some letters", "small-web");
    expect(store).toMatchObject({ error: null, searchResults: { query: "some letters", feeds: [foundFeed("a")] } });

    store.close();
    await store.setSource("feedly");
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("keeps the other results after adding one", async () => {
    const [first, second] = [foundFeed("a"), foundFeed("b")];
    search.mockResolvedValue([first, second]);
    store.setAddress("some letters");
    await store.submit();
    await store.addFound(first);
    expect(store.searchResults?.feeds).toEqual([first, second]);
    expect([store.isAdded(first), store.isAdded(second)]).toEqual([true, false]);

    find.mockRejectedValueOnce(new Error("Gone"));
    await store.addFound(second);
    expect(store).toMatchObject({ chosenFeed: second, error: new Error("Gone") });
    expect(store.isAdded(second)).toBe(false);

    store.close();
    expect(store).toMatchObject({ searchResults: null, chosenFeed: null, error: null });
  });

  it("recognizes a feed that was added earlier, whichever scheme it's listed with", () => {
    expect(store.isAdded({ ...foundFeed("old"), url: "http://old.example/feed" })).toBe(true);
    expect(store.isAdded(foundFeed("new"))).toBe(false);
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
