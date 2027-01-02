import {
  AddFeedStore,
  ContentQueue,
  FeedStore,
  FrontPageFilterStore,
  InboxStore,
  type Library,
  ListPageScrollStore,
  PostEditor,
  type PostFilter,
  PostListStore,
  PostListStoreFactory,
  PrioritizingStore,
  SavedListStore,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { HomePage } from "../HomePage.tsx";

const NOW = new Date(2026, 11, 29, 15).getTime();
const DAY_MS = 24 * 60 * 60 * 1000;

interface StatusCounts {
  ready: number;
  pending: number;
  failed: number;
}

describe("HomePage", () => {
  const listPosts = vi.fn();
  const startBatch = vi.fn();
  let counts: StatusCounts;
  let olderCounts: StatusCounts;
  let lastPrioritized: number | null;

  beforeEach(() => {
    vi.resetAllMocks();
    listPosts.mockResolvedValue([]);
    counts = { ready: 0, pending: 0, failed: 0 };
    olderCounts = { ready: 0, pending: 0, failed: 0 };
    lastPrioritized = null;
  });

  const countPosts = vi.fn();

  function renderPage(): void {
    countPosts.mockImplementation(async ({ contentStatus, before }: PostFilter) => {
      const matching = before === undefined ? counts : olderCounts;
      return matching[contentStatus!];
    });
    const library = {
      listPosts,
      countPosts,
      findLastPrioritized: async () => lastPrioritized,
      listSavedLists: async () => [{ id: 3, name: "Recipes", postCount: 1 }],
    } as unknown as Library;
    const feeds = { revision: 0, feeds: [{ id: 1, title: "Alpha" }] } as unknown as FeedStore;
    const savedLists = new SavedListStore(library, feeds);
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, feeds],
      [SavedListStore, savedLists],
      [FrontPageFilterStore, new FrontPageFilterStore(feeds, savedLists)],
      [AddFeedStore, {}],
      [ContentQueue, { finishedCount: 0, moveToFront: vi.fn() }],
      [InboxStore, new InboxStore(library, { now: () => NOW })],
      [PrioritizingStore, { start: startBatch }],
      [PostEditor, {}],
      [ListPageScrollStore, new ListPageScrollStore()],
      [PostListStoreFactory, { create: () => new PostListStore(library) }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <HomePage />
      </MockServiceProvider>,
    );
  }

  it("asks for one batch, without saying how many more are waiting", async () => {
    const user = userEvent.setup();
    counts.ready = 23;
    lastPrioritized = NOW - DAY_MS;
    renderPage();
    const button = await screen.findByRole("button", { name: "Prioritize 10 new posts" });
    expect(document.activeElement).toBe(button);
    expect(screen.queryByText(/23/)).toBeNull();

    const batch = [{ id: 5 }];
    listPosts.mockResolvedValue(batch);
    await user.click(button);
    expect(startBatch).toHaveBeenCalledExactlyOnceWith(batch);
  });

  it("says how many are waiting once a batch was finished today", async () => {
    counts.ready = 13;
    lastPrioritized = NOW - 1000;
    renderPage();
    expect(await screen.findByText("13 posts waiting")).toBeTruthy();
    const button = screen.getByRole("button", { name: "Prioritize 10 new posts" });
    expect(document.activeElement).not.toBe(button);
  });

  it("says so when nothing is waiting", async () => {
    renderPage();
    expect(await screen.findByText("You're all caught up!")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Prioritize/ })).toBeNull();
  });

  it("doesn't say you're caught up while posts are being prepared", async () => {
    counts.pending = 2;
    renderPage();
    expect(await screen.findByText("Preparing 2 new posts")).toBeTruthy();
    expect(screen.queryByText("You're all caught up!")).toBeNull();
  });

  it("offers older posts apart from new ones, without mentioning those that failed", async () => {
    const user = userEvent.setup();
    olderCounts = { ready: 1, pending: 0, failed: 4 };
    renderPage();
    const button = await screen.findByRole("button", { name: "Prioritize 1 older post" });
    expect(screen.getByText("You're all caught up!")).toBeTruthy();
    expect(screen.queryByText(/Couldn't get/)).toBeNull();
    await user.click(button);
    expect(listPosts).toHaveBeenLastCalledWith(expect.objectContaining({ before: NOW - 7 * DAY_MS }), 10);
    expect(startBatch).toHaveBeenCalledOnce();
  });

  it("filters the reading list from a bar that starts out closed", async () => {
    const user = userEvent.setup();
    renderPage();
    const toggle = await screen.findByRole("button", { name: "Filters" });
    expect(toggle.ariaExpanded).toBe("false");
    expect(screen.queryByRole("checkbox", { name: "High" })).toBeNull();

    await user.click(toggle);
    expect(toggle.ariaExpanded).toBe("true");
    await user.click(await screen.findByRole("checkbox", { name: "High" }));
    await user.click(screen.getByRole("switch", { name: "Show done" }));
    await user.click(screen.getByRole("combobox", { name: "Feed" }));
    await user.click(await screen.findByRole("option", { name: "Alpha" }));
    await user.click(screen.getByRole("combobox", { name: "List" }));
    await user.click(await screen.findByRole("option", { name: "Recipes" }));
    const filter = { prioritized: true, unfinished: false, priorities: ["high"], feedId: 1, savedTo: 3 };
    expect(listPosts).toHaveBeenLastCalledWith(filter, expect.any(Number));
    expect(await screen.findByText("No posts match these filters.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(listPosts).toHaveBeenLastCalledWith({ prioritized: true, unfinished: true }, expect.any(Number));
    expect(await screen.findByText("Posts you prioritize are listed here.")).toBeTruthy();
  });
});
