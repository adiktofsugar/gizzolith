import { ContentQueue, FeedStore, type Library, type ListedPost, ListPageScrollStore, type Post, PostEditor, type PostFilter, PostListStore, PostListStoreFactory } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { PostTable } from "../PostTable.tsx";

const POST: ListedPost = {
  id: 1,
  feedId: 7,
  feedTitle: "Alpha",
  url: "https://a.example/1",
  title: "Hello",
  author: "Ann",
  date: Date.parse("2026-12-01T12:00:00Z"),
  priority: null,
  lastOpenedAt: null,
  doneAt: null,
  readPercent: null,
  content: { status: "ready", source: "feed", wordCount: 1, problem: null },
  listNote: null,
};

describe("PostTable", () => {
  const listPosts = vi.fn();
  const setPriority = vi.fn();
  const clearPriorities = vi.fn();
  const removeFromList = vi.fn();
  const markDone = vi.fn();
  const markNotDone = vi.fn();
  const moveToFront = vi.fn();
  const retry = vi.fn();
  const library = { listPosts } as unknown as Library;

  beforeEach(() => {
    listPosts.mockReset();
    setPriority.mockReset();
    clearPriorities.mockReset();
  });

  function renderTable(showFeed = true, filter: PostFilter = { feedId: 7 }): void {
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [ContentQueue, { stateOf: (post: Post) => post.content ?? { status: "downloading" }, moveToFront, retry }],
      [PostEditor, { setPriority, clearPriorities, removeFromList, markDone, markNotDone }],
      [ListPageScrollStore, new ListPageScrollStore()],
      [PostListStoreFactory, { create: () => new PostListStore(library) }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <PostTable filter={filter} showFeed={showFeed} emptyMessage="Nothing here" />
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
    expect(moveToFront).toHaveBeenLastCalledWith(posts);

    await user.click(screen.getByRole("button", { name: "Why it failed: Gone" }));
    expect(await screen.findByText("The site answered with HTTP 403")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again: Gone" }));
    expect(retry).toHaveBeenCalledExactlyOnceWith(posts[2]);

    expect(screen.getByRole("button", { name: "Raise priority: New" }).ariaDisabled).toBe("true");
    expect(screen.getByRole("button", { name: "Lower priority: New" }).ariaDisabled).toBe("true");
  });

  it("moves a post's priority up or down, as far as it goes", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([
      { ...POST, title: "Top", priority: "high" },
      { ...POST, id: 2, title: "Bottom", priority: "low" },
    ]);
    renderTable();
    expect((await screen.findByRole("button", { name: "Raise priority: Top" })).ariaDisabled).toBe("true");
    expect(screen.getByRole("button", { name: "Lower priority: Bottom" }).ariaDisabled).toBe("true");

    await user.click(screen.getByRole("button", { name: "Lower priority: Top" }));
    await user.click(screen.getByRole("button", { name: "Raise priority: Bottom" }));
    expect(setPriority.mock.calls).toEqual([[1, "mediocre"], [2, "mediocre"]]);
  });

  it("says what a button does on hover, even while it can't be used", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([POST]);
    renderTable();
    const clear = await screen.findByRole("button", { name: "Clear priority: Hello" });
    await user.hover(clear);
    expect((await screen.findByRole("tooltip")).textContent).toBe("Clear priority");
    await user.click(clear);
    expect(clearPriorities).not.toHaveBeenCalled();
  });

  it("clears a post's priority, if it has one", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([POST, { ...POST, id: 2, title: "Top", priority: "high" }]);
    renderTable();
    expect((await screen.findByRole("button", { name: "Clear priority: Hello" })).ariaDisabled).toBe("true");
    await user.click(screen.getByRole("button", { name: "Clear priority: Top" }));
    expect(clearPriorities).toHaveBeenCalledExactlyOnceWith([2]);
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

  it("shows a saved list's notes, and takes posts out of it", async () => {
    listPosts.mockResolvedValue([{ ...POST, listNote: "Read twice" }]);
    renderTable(true, { listId: 3 });
    expect(await screen.findByText("Read twice")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove from list: Hello" }));
    expect(removeFromList).toHaveBeenCalledExactlyOnceWith(1, 3);
  });

  it("says so when there are no posts", async () => {
    listPosts.mockResolvedValue([]);
    renderTable();
    expect(await screen.findByText("Nothing here")).toBeTruthy();
  });

  it("shows a failure to load in place of the posts, until trying again works", async () => {
    listPosts.mockRejectedValueOnce(new Error("The disk is full")).mockResolvedValue([POST]);
    renderTable();
    const alert = within(await screen.findByRole("alert"));
    expect(alert.getByText("The disk is full")).toBeTruthy();
    await userEvent.click(alert.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Hello" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
