import {
  AsyncState,
  type ContentCache,
  ContentQueue,
  type ContentUsage,
  FeedStore,
  InboxStore,
  type Library,
  PostEditor,
  PostListStore,
  PostListStoreFactory,
  StorageStore,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { StoragePage } from "../StoragePage.tsx";

const USAGE: ContentUsage = {
  feed: { fileCount: 1, bytes: 1500 },
  small: { fileCount: 1200, bytes: 250_000_000, limitBytes: 1_000_000_000 },
  large: { fileCount: 0, bytes: 0, limitBytes: 3_000_000_000 },
};

describe("StoragePage", () => {
  const measureUsage = vi.fn();
  const freeSpace = vi.fn();
  let freeSpaceState: AsyncState;
  const deleteAllSiteContent = vi.fn();
  const deleteAllFeedContent = vi.fn();
  const forgetValidators = vi.fn();
  const clearLastPrioritized = vi.fn();
  const listPosts = vi.fn();
  const clearPriorities = vi.fn();
  const findLastPrioritized = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    freeSpaceState = new AsyncState();
    measureUsage.mockResolvedValue(USAGE);
    listPosts.mockResolvedValue([]);
    findLastPrioritized.mockResolvedValue(Date.now());
  });

  function renderPage(): void {
    const contents = { measureUsage, deleteAllSiteContent, deleteAllFeedContent } as unknown as ContentCache;
    const inboxLibrary = { countPosts: async () => 0, findLastPrioritized, clearLastPrioritized } as unknown as Library;
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [ContentQueue, { finishedCount: 0, freeSpace, asyncStates: { freeSpace: freeSpaceState } }],
      [StorageStore, new StorageStore(contents, { forgetValidators } as unknown as Library)],
      [InboxStore, new InboxStore(inboxLibrary, { now: () => Date.now() })],
      [PostEditor, { clearPriorities }],
      [PostListStoreFactory, { create: () => new PostListStore({ listPosts } as unknown as Library) }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <StoragePage />
      </MockServiceProvider>,
    );
  }

  it("shows how much space each kind of content takes, and its limit if it has one", async () => {
    renderPage();
    const articles = within(await screen.findByRole("region", { name: "Articles" }));
    const fileCount = (1200).toLocaleString();
    expect(articles.getByText(`250 MB of 1 GB (${fileCount} files)`)).toBeTruthy();
    expect(articles.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");

    const feedContent = within(screen.getByRole("region", { name: "Feed content" }));
    expect(feedContent.getByText("1.5 kB (1 file)")).toBeTruthy();
    expect(feedContent.queryByRole("progressbar")).toBeNull();
  });

  it("empties only the cache once that's confirmed, then shows what's left", async () => {
    const user = userEvent.setup();
    const emptied = { ...USAGE, small: { ...USAGE.small, fileCount: 0, bytes: 0 } };
    measureUsage.mockReset().mockResolvedValueOnce(USAGE).mockResolvedValue(emptied);
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Empty cache" }));
    expect(deleteAllSiteContent).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Delete files" }));
    expect(await screen.findByText("0 B of 1 GB (0 files)")).toBeTruthy();
    expect(deleteAllSiteContent).toHaveBeenCalledOnce();
    expect(deleteAllFeedContent).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Empty cache" })).toHaveProperty("disabled", true);
  });

  it("deletes feed content once that's confirmed, and lets feeds send it again", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Delete feed content" }));
    expect(deleteAllFeedContent).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Delete permanently" }));
    await vi.waitFor(() => expect(deleteAllFeedContent).toHaveBeenCalledOnce());
    expect(forgetValidators).toHaveBeenCalledOnce();
    expect(deleteAllSiteContent).not.toHaveBeenCalled();
  });

  it("says when a batch was last finished, and clears that", async () => {
    const user = userEvent.setup();
    renderPage();
    const section = within(await screen.findByRole("region", { name: "Last prioritized" }));
    expect(section.getByText(/^Today at /)).toBeTruthy();
    await user.click(section.getByRole("button", { name: "Clear last prioritized" }));
    expect(clearLastPrioritized).toHaveBeenCalledOnce();
  });

  it("has nothing to clear when no batch was ever finished", async () => {
    findLastPrioritized.mockResolvedValue(null);
    renderPage();
    const section = within(await screen.findByRole("region", { name: "Last prioritized" }));
    expect(section.getByText("Never")).toBeTruthy();
    expect(section.getByRole("button", { name: "Clear last prioritized" })).toHaveProperty("disabled", true);
  });

  function samplePost(id: number, title: string) {
    return { id, feedId: 7, title, feedTitle: `Feed of ${title}`, priority: "high" };
  }

  it("clears the priority of posts selected by their row or checkbox", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([samplePost(1, "One"), samplePost(2, "Two"), samplePost(3, "Three")]);
    renderPage();
    expect(await screen.findByRole("button", { name: "Clear priority" })).toHaveProperty("disabled", true);
    await user.click(screen.getByText("Feed of One"));
    await user.click(screen.getByRole("checkbox", { name: "Select: Two" }));
    await user.click(screen.getByText("Feed of Three"));
    await user.click(screen.getByText("Feed of Three"));
    await user.click(screen.getByRole("button", { name: "Clear priority of 2 posts" }));
    expect(clearPriorities).toHaveBeenCalledExactlyOnceWith([1, 2]);
  });

  it("selects every listed post at once, and none after choosing other dates", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([samplePost(1, "One"), samplePost(2, "Two")]);
    renderPage();
    await user.click(await screen.findByRole("checkbox", { name: "Select all" }));
    expect(screen.getByRole("button", { name: "Clear priority of 2 posts" })).toBeTruthy();
    const { prioritizedSince } = listPosts.mock.lastCall![0];
    expect(Math.round((Date.now() - prioritizedSince) / (24 * 60 * 60 * 1000))).toBe(7);

    await user.click(screen.getByRole("button", { name: "Prioritized: Last 7 days" }));
    await user.click(await screen.findByRole("button", { name: "All time" }));
    expect(listPosts).toHaveBeenLastCalledWith({ prioritizedSince: 0 }, 101);
    expect(screen.getByRole("button", { name: "Clear priority" })).toHaveProperty("disabled", true);
  });

  it("shows a failure to load", async () => {
    measureUsage.mockRejectedValue(new Error("The dev server isn't responding"));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toContain("The dev server isn't responding");
  });

  it("shows that old files couldn't be removed, until trying again works", async () => {
    const user = userEvent.setup();
    await freeSpaceState.run(() => Promise.reject(new Error("The disk is full")));
    freeSpace.mockImplementation(() => freeSpaceState.run(async () => {}));
    renderPage();
    const alert = within(await screen.findByRole("alert"));
    expect(alert.getByText("The disk is full")).toBeTruthy();
    await user.click(alert.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(measureUsage).toHaveBeenCalledTimes(2);
  });

  it("shows a failure to empty the cache, and still what's in it", async () => {
    const user = userEvent.setup();
    deleteAllSiteContent.mockRejectedValue(new Error("The disk is full"));
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Empty cache" }));
    await user.click(await screen.findByRole("button", { name: "Delete files" }));
    const cache = within(await screen.findByRole("region", { name: "Cache" }));
    expect((await cache.findByRole("alert")).textContent).toContain("The disk is full");
    expect(cache.getByRole("region", { name: "Articles" })).toBeTruthy();
  });
});
