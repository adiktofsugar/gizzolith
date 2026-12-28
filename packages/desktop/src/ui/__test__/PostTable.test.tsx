import { FeedStore, type Library, type Post, PostListStore, PostListStoreFactory } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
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
};

describe("PostTable", () => {
  const listPosts = vi.fn();
  const library = { listPosts } as unknown as Library;

  beforeEach(() => {
    listPosts.mockReset();
  });

  function renderTable(showFeed = true): void {
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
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
