import { FeedStore, LabelingStore, type Library, type Post, PostEditor, PostListStore, PostListStoreFactory } from "@feed-reader/core";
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
};

describe("PostTable", () => {
  const listPosts = vi.fn();
  const clearExcitement = vi.fn();
  const markDone = vi.fn();
  const markNotDone = vi.fn();
  const library = { listPosts } as unknown as Library;

  beforeEach(() => {
    listPosts.mockReset();
    clearExcitement.mockReset();
  });

  function renderTable(showFeed = true): void {
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [LabelingStore, {}],
      [PostEditor, { clearExcitement, markDone, markNotDone }],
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

  it("offers to clear the label only on a labeled post", async () => {
    const user = userEvent.setup();
    listPosts.mockResolvedValue([POST, { ...POST, id: 2, title: "Labeled", excitement: "high" }]);
    renderTable();
    await user.click(await screen.findByRole("button", { name: "Options for Hello" }));
    await screen.findByRole("menuitem", { name: "Label" });
    expect(screen.queryByRole("menuitem", { name: "Clear label" })).toBeNull();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Options for Labeled" }));
    await user.click(await screen.findByRole("menuitem", { name: "Clear label" }));
    expect(clearExcitement).toHaveBeenCalledWith(2);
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
