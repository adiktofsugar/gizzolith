import {
  AddFeedStore,
  ContentQueue,
  FeedStore,
  InboxStore,
  type Library,
  PostEditor,
  type PostFilter,
  PostListStore,
  PostListStoreFactory,
  PrioritizingStore,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { HomePage } from "../HomePage.tsx";

const NOW = new Date(2026, 11, 29, 15).getTime();
const DAY_MS = 24 * 60 * 60 * 1000;

describe("HomePage", () => {
  const listPosts = vi.fn();
  const startBatch = vi.fn();
  let counts: { ready: number; pending: number; failed: number };
  let lastPrioritized: number | null;

  beforeEach(() => {
    vi.resetAllMocks();
    listPosts.mockResolvedValue([]);
    counts = { ready: 0, pending: 0, failed: 0 };
    lastPrioritized = null;
  });

  const countPosts = vi.fn();

  function renderPage(): void {
    countPosts.mockImplementation(async ({ contentStatus }: PostFilter) => counts[contentStatus!]);
    const library = { listPosts, countPosts, findLastPrioritized: async () => lastPrioritized } as unknown as Library;
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0, feeds: [{ id: 1 }] }],
      [AddFeedStore, {}],
      [ContentQueue, { finishedCount: 0, moveToFront: vi.fn() }],
      [InboxStore, new InboxStore(library, { now: () => NOW })],
      [PrioritizingStore, { start: startBatch }],
      [PostEditor, {}],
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
    expect(await screen.findByRole("heading", { name: "Prioritize 10 posts" })).toBeTruthy();
    expect(screen.queryByText(/23/)).toBeNull();

    const batch = [{ id: 5 }];
    listPosts.mockResolvedValue(batch);
    await user.click(screen.getByRole("button", { name: "Start" }));
    expect(startBatch).toHaveBeenCalledExactlyOnceWith(batch);
  });

  it("says how many are waiting once a batch was finished today", async () => {
    counts.ready = 13;
    lastPrioritized = NOW - 1000;
    renderPage();
    expect(await screen.findByText("13 posts to prioritize")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /^Prioritize/ })).toBeNull();
  });

  it("says so when nothing is waiting", async () => {
    renderPage();
    expect(await screen.findByText("You're all caught up!")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
  });

  it("doesn't say you're caught up while posts are being prepared", async () => {
    counts.pending = 2;
    renderPage();
    expect(await screen.findByText("Preparing 2 posts")).toBeTruthy();
    expect(screen.queryByText("You're all caught up!")).toBeNull();
  });

  it("covers the last 7 days until another range is chosen", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Inbox dates: Last 7 days" }));
    expect(countPosts).toHaveBeenLastCalledWith(expect.objectContaining({ since: NOW - 7 * DAY_MS }));
    await user.click(await screen.findByRole("button", { name: "Last 30 days" }));
    expect(await screen.findByRole("button", { name: "Inbox dates: Last 30 days" })).toBeTruthy();
    expect(countPosts).toHaveBeenLastCalledWith(expect.objectContaining({ since: NOW - 30 * DAY_MS }));
  });

  it("covers whole days chosen from the calendar", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Inbox dates: Last 7 days" }));
    const [firstDay] = await screen.findAllByRole("button", { name: /^1 \w+ \d{4}$/ });
    await user.click(firstDay!);
    await user.click(firstDay!);
    await vi.waitFor(() => {
      const { since, before } = countPosts.mock.lastCall![0] as Required<PostFilter>;
      expect(new Date(since).getDate()).toBe(1);
      expect(new Date(before).getDate()).toBe(2);
    });
  });
});
