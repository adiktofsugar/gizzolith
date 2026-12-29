import { ContentQueue, FeedStore, type Library, type Post, PostEditor, PostListStore, PostListStoreFactory } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { PostTable } from "../PostTable.tsx";

const POST: Post = {
  id: 1,
  feedId: 7,
  feedTitle: "Alpha",
  url: "https://a.example/1",
  title: "Hello",
  author: "Ann",
  date: Date.parse("2026-12-01T12:00:00Z"),
  excitement: null,
  lastOpenedAt: null,
  doneAt: null,
  readPercent: null,
  content: { status: "ready", source: "feed", wordCount: 1, problem: null },
};

describe("PostTable", () => {
  const listPosts = vi.fn();
  const setExcitement = vi.fn();
  const markDone = vi.fn();
  const markNotDone = vi.fn();
  const prioritize = vi.fn();
  const retry = vi.fn();
  const library = { listPosts } as unknown as Library;

  beforeEach(() => {
    listPosts.mockReset();
    setExcitement.mockReset();
  });

  function renderTable(showFeed = true): void {
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [ContentQueue, { stateOf: (post: Post) => post.content ?? { status: "downloading" }, prioritize, retry }],
      [PostEditor, { setExcitement, markDone, markNotDone }],
      [PostListStoreFactory, { create: () => new PostListStore(library) }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <PostTable filter={{ feedId: 7 }} showFeed={showFeed} emptyMessage="Nothing here" />
      </MockServiceProvider>,
    );
  }

  it("lists posts matching the filter, linking to their feed", async () => {
    listPosts.mockResolvedValue([POST]);
    renderTable();
    expect(await screen.findByRole("link", { name: "Alpha" })).toHaveProperty("pathname", "/feeds/7");
    expect(listPosts).toHaveBeenCalledWith({ text: undefined, feedId: 7 }, 101);
  });

  it("links a post to its display page, even without an address of its own", async () => {
    listPosts.mockResolvedValue([{ ...POST, url: null }]);
    renderTable(false);
    expect(await screen.findByRole("link", { name: "Hello" })).toHaveProperty("pathname", "/display/7/1");
  });

  it("says how much of a post has been read, once some has", async () => {
    listPosts.mockResolvedValue([POST, { ...POST, id: 2, title: "Started", lastOpenedAt: POST.date, readPercent: 40 }]);
    renderTable();
    const [unread, started] = await screen.findAllByRole("listitem");
    expect(within(unread!).queryByText(/% read/)).toBeNull();
    expect(within(started!).getByText("40% read")).toBeTruthy();
  });

  it("says how long a post is, or how far getting it is, with a way to try again", async () => {
    const user = userEvent.setup();
    const failed = { status: "failed", source: null, wordCount: null, problem: "The site answered with HTTP 403" } as const;
    const posts = [POST, { ...POST, id: 2, title: "New", content: null }, { ...POST, id: 3, title: "Gone", content: failed }];
    listPosts.mockResolvedValue(posts);
    renderTable();
    const rows = await screen.findAllByRole("listitem");
    expect(within(rows[0]!).getByText("1 word")).toBeTruthy();
    expect(within(rows[1]!).getByText("Downloading")).toBeTruthy();
    expect(within(rows[2]!).getByText("Failed")).toBeTruthy();
    expect(prioritize).toHaveBeenLastCalledWith(posts);

    await user.click(screen.getByRole("button", { name: "Why it failed: Gone" }));
    expect(await screen.findByText("The site answered with HTTP 403")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again: Gone" }));
    expect(retry).toHaveBeenCalledExactlyOnceWith(posts[2]);

    expect(screen.getByRole("button", { name: "Raise priority: New" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Lower priority: New" })).toHaveProperty("disabled", true);
  });

  it("moves a post's priority up or down, as far as it goes", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([
      { ...POST, title: "Top", excitement: "high" },
      { ...POST, id: 2, title: "Bottom", excitement: "low" },
    ]);
    renderTable();
    expect(await screen.findByRole("button", { name: "Raise priority: Top" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Lower priority: Bottom" })).toHaveProperty("disabled", true);

    await user.click(screen.getByRole("button", { name: "Lower priority: Top" }));
    await user.click(screen.getByRole("button", { name: "Raise priority: Bottom" }));
    expect(setExcitement.mock.calls).toEqual([[1, "mediocre"], [2, "mediocre"]]);
  });

  it("marks a post as done, or brings it back", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([POST, { ...POST, id: 2, title: "Finished", doneAt: POST.date }]);
    renderTable();
    await user.click(await screen.findByRole("button", { name: "Done: Hello" }));
    expect(markDone).toHaveBeenCalledExactlyOnceWith(1);
    await user.click(screen.getByRole("button", { name: "Not done: Finished" }));
    expect(markNotDone).toHaveBeenCalledExactlyOnceWith(2);
  });

  it("says so when there are no posts", async () => {
    listPosts.mockResolvedValue([]);
    renderTable();
    expect(await screen.findByText("Nothing here")).toBeTruthy();
  });

  it("reports a failure to load", async () => {
    listPosts.mockRejectedValue(new Error("The dev server isn't responding"));
    renderTable();
    expect(await screen.findByText("The dev server isn't responding")).toBeTruthy();
  });
});
