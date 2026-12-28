import { FeedStore, type Library, type Post, PostList, PostListFactory, PostOpener } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../test-support/mock-service-provider.tsx";
import { PostTable } from "./PostTable.tsx";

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
  const open = vi.fn();

  beforeEach(() => {
    listPosts.mockReset();
    open.mockReset().mockResolvedValue(undefined);
  });

  function renderTable(showFeed = true): void {
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [PostListFactory, { create: () => new PostList(library) }],
      [PostOpener, { open }],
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

  it("opens a post through the opener rather than leaving the app", async () => {
    listPosts.mockResolvedValue([POST]);
    renderTable(false);
    await userEvent.click(await screen.findByRole("link", { name: "Hello" }));
    expect(open).toHaveBeenCalledExactlyOnceWith(POST);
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
