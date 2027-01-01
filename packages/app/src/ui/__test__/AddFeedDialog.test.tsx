import {
  AddFeedStore,
  type ContentCache,
  type ContentQueue,
  FeedNotFoundError,
  type FeedSearch,
  FeedStore,
  type Library,
  type LibrarySnapshots,
  type Platform,
  PlatformStore,
  type SharedText,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { act, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { AddFeedDialog } from "../AddFeedDialog.tsx";

describe("AddFeedDialog", () => {
  const find = vi.fn();
  const search = vi.fn<FeedSearch["search"]>();
  let dialog: AddFeedStore;

  beforeEach(() => {
    find.mockReset();
    search.mockReset();
    const library = {
      listFeeds: async () => [],
      subscribe: async ({ title }: { title: string }) => ({ id: 1, title }),
      markContentOutdated: vi.fn(),
      saveFetchedFeed: vi.fn(),
    } as unknown as Library;
    const contents = { saveFeedContent: async () => [] } as unknown as ContentCache;
    const queue = { start: vi.fn() } as unknown as ContentQueue;
    const fetcher = { find } as unknown as ConstructorParameters<typeof FeedStore>[1];
    const feeds = new FeedStore(library, fetcher, contents, {} as LibrarySnapshots, queue);
    dialog = new AddFeedStore(feeds, {} as SharedText, { search } as unknown as FeedSearch);
    dialog.open();
  });

  function show(platform: Platform = "windows"): void {
    const services = new Map<Token<unknown>, unknown>([
      [AddFeedStore, dialog],
      [PlatformStore, { platform }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <AddFeedDialog />
      </MockServiceProvider>,
    );
  }

  async function submit(address: string): Promise<void> {
    await userEvent.type(screen.getByLabelText("Name, topic or address"), address);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
  }

  function findFeed(title: string): void {
    find.mockResolvedValueOnce({ url: `https://${title}.example/feed`, parsed: { title, siteUrl: null, posts: [] } });
  }

  const addressField = () => screen.getByLabelText("Name, topic or address");

  it("stays open to say what was added, until another feed replaces it", async () => {
    show();
    findFeed("Alpha");
    await submit("a.example");
    expect(find).toHaveBeenCalledExactlyOnceWith("a.example");
    expect(await screen.findByText("Added Alpha")).toBeTruthy();
    expect(addressField()).toHaveProperty("value", "");

    findFeed("Beta");
    await submit("b.example");
    expect(await screen.findByText("Added Beta")).toBeTruthy();
    expect(screen.queryByText("Added Alpha")).toBeNull();
  });

  it("keeps the address when adding fails, and drops the earlier success", async () => {
    show();
    findFeed("Alpha");
    await submit("a.example");
    await screen.findByText("Added Alpha");
    find.mockRejectedValueOnce(new Error("No feed found"));
    await submit("b.example");
    expect(await screen.findByText("No feed found")).toBeTruthy();
    expect(addressField()).toHaveProperty("value", "b.example");
    expect(screen.queryByText("Added Alpha")).toBeNull();
  });

  it("forgets the result once it's closed", async () => {
    show();
    findFeed("Alpha");
    await submit("a.example");
    await screen.findByText("Added Alpha");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    act(() => dialog.open());
    expect(await screen.findByLabelText("Name, topic or address")).toBeTruthy();
    expect(screen.queryByText("Added Alpha")).toBeNull();
  });

  async function searchFor(query: string): Promise<void> {
    await userEvent.type(addressField(), query);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
  }

  it("lists what a search found, and adds from there", async () => {
    show();
    const alpha = { url: "https://Alpha.example/feed", title: "Alpha", siteUrl: "https://www.alpha.example/" };
    const beta = { url: "https://Beta.example/feed", title: "Beta", siteUrl: null };
    search.mockResolvedValue([
      { ...alpha, description: "About A", subscriberCount: 1234 },
      { ...beta, description: null, subscriberCount: null },
    ]);
    await searchFor("some letters");
    expect(await screen.findByText(/^alpha\.example · 1.?234 subscribers$/)).toBeTruthy();
    expect(screen.getByText("About A")).toBeTruthy();

    findFeed("Alpha");
    await userEvent.click(screen.getByRole("button", { name: "Add Alpha" }));
    expect(await screen.findByRole("button", { name: "Added Alpha" })).toHaveProperty("disabled", true);

    find.mockRejectedValueOnce(new Error("It's gone"));
    await userEvent.click(screen.getByRole("button", { name: "Add Beta" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("It's gone");
    expect(alert.closest("li")?.textContent).toContain("Beta");
    expect(screen.getAllByText("It's gone")).toHaveLength(1);
  });

  it("says why an address was searched for instead", async () => {
    show();
    find.mockRejectedValueOnce(new FeedNotFoundError("No such site"));
    search.mockResolvedValueOnce([]);
    await submit("node.js");
    expect(await screen.findByText("Couldn't add it as an address: No such site")).toBeTruthy();
    expect(screen.getByText("No feeds found for “node.js”")).toBeTruthy();
  });

  it("repeats the search in the other source", async () => {
    show();
    const alpha = { url: "https://alpha.example/feed", title: "Alpha", siteUrl: null, description: null };
    search.mockResolvedValueOnce([]);
    await searchFor("some letters");
    await screen.findByText("No feeds found for “some letters”");

    search.mockResolvedValueOnce([{ ...alpha, subscriberCount: null }]);
    await userEvent.click(screen.getByRole("radio", { name: "Kagi Small Web" }));
    expect(await screen.findByText("Alpha")).toBeTruthy();
    expect(search.mock.calls).toEqual([
      ["some letters", "feedly"],
      ["some letters", "small-web"],
    ]);
  });

  it("says when a search finds nothing or fails", async () => {
    show();
    search.mockResolvedValueOnce([]);
    await searchFor("zzz zzz");
    expect(await screen.findByText("No feeds found for “zzz zzz”")).toBeTruthy();

    search.mockRejectedValueOnce(new Error("Couldn't search"));
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("Couldn't search")).toBeTruthy();
    expect(screen.queryByText("No feeds found for “zzz zzz”")).toBeNull();
  });

  it.each<[Platform, boolean]>([
    ["android", true],
    ["windows", false],
    ["linux", false],
  ])("on %s, mentions sharing: %s", (platform, isMentioned) => {
    show(platform);
    expect(screen.queryByText(/sharing a link/) !== null).toBe(isMentioned);
  });
});
