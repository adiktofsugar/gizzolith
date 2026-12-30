import {
  type ContentCache,
  ContentQueue,
  type ContentUsage,
  FeedStore,
  InboxStore,
  type Library,
  PriorityCleanupStore,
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
  const deleteAllSiteContent = vi.fn();
  const deleteAllFeedContent = vi.fn();
  const forgetValidators = vi.fn();
  const clearLastPrioritized = vi.fn();
  const loadPriorities = vi.fn();
  const clearPriorities = vi.fn();
  let inbox: object;

  beforeEach(() => {
    vi.resetAllMocks();
    measureUsage.mockResolvedValue(USAGE);
    inbox = { isLoaded: true, lastPrioritizedAt: Date.now(), load: vi.fn(), loadIfNewDay: vi.fn(), clearLastPrioritized };
  });

  function renderPage(): void {
    const contents = { measureUsage, deleteAllSiteContent, deleteAllFeedContent } as unknown as ContentCache;
    const listed = { id: 1, feedId: 7, title: "Hello", feedTitle: "Alpha", priority: "high" };
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [ContentQueue, { finishedCount: 0 }],
      [StorageStore, new StorageStore(contents, { forgetValidators } as unknown as Library)],
      [InboxStore, inbox],
      [PriorityCleanupStore, { isLoaded: true, posts: [listed], total: 3, load: loadPriorities, clear: clearPriorities }],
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
    inbox = { ...inbox, lastPrioritizedAt: null };
    renderPage();
    const section = within(await screen.findByRole("region", { name: "Last prioritized" }));
    expect(section.getByText("Never")).toBeTruthy();
    expect(section.getByRole("button", { name: "Clear last prioritized" })).toHaveProperty("disabled", true);
  });

  it("lists the priorities to clear, from the past week unless another time is chosen", async () => {
    const user = userEvent.setup();
    renderPage();
    const priorities = within(await screen.findByRole("region", { name: "Priorities" }));
    expect(loadPriorities).toHaveBeenLastCalledWith("week");
    expect(priorities.getByRole("link", { name: "Hello" })).toBeTruthy();
    expect(priorities.getByText("And 2 more")).toBeTruthy();

    await user.click(priorities.getByRole("combobox", { name: "Prioritized in the" }));
    await user.click(await screen.findByRole("option", { name: "All time" }));
    expect(loadPriorities).toHaveBeenLastCalledWith("all");
    await user.click(await priorities.findByRole("button", { name: "Clear 3 priorities" }));
    expect(clearPriorities).toHaveBeenCalledOnce();
  });

  it("reports a failure to load", async () => {
    measureUsage.mockRejectedValue(new Error("The dev server isn't responding"));
    renderPage();
    expect(await screen.findByText("The dev server isn't responding")).toBeTruthy();
  });
});
