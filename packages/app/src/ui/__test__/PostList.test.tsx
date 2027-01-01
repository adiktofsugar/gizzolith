import {
  ContentQueue,
  FeedStore,
  type Library,
  ListPageScrollStore,
  type Post,
  PostListStore,
  PostListStoreFactory,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { PostList } from "../PostList.tsx";

describe("coming back to a PostList", () => {
  const scrollTo = vi.fn();
  const listPosts = vi.fn();

  beforeEach(() => {
    scrollTo.mockReset();
    const posts = Array.from({ length: 300 }, (_, id) => ({ id }) as Post);
    listPosts.mockReset().mockImplementation(async (_filter, limit: number) => posts.slice(0, limit));
    vi.stubGlobal("scrollTo", scrollTo);
    vi.stubGlobal("scrollY", 0);
  });
  afterEach(() => vi.unstubAllGlobals());

  function List({ feedId }: { feedId: number }) {
    return (
      <PostList filter={{ feedId }} emptyMessage="">
        {(posts) => <p>{posts.length} listed</p>}
      </PostList>
    );
  }

  function renderPages(): void {
    const library = { listPosts } as unknown as Library;
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [ContentQueue, { moveToFront: vi.fn() }],
      [ListPageScrollStore, new ListPageScrollStore()],
      [PostListStoreFactory, { create: () => new PostListStore(library) }],
    ]);
    render(
      <MockServiceProvider services={services} path="/one">
        <Link to="/one">One</Link>
        <Link to="/two">Two</Link>
        <Link to="/post">Post</Link>
        <Routes>
          <Route path="/one" element={<List key="one" feedId={1} />} />
          <Route path="/two" element={<List key="two" feedId={2} />} />
          <Route path="/post" element="A post" />
        </Routes>
      </MockServiceProvider>,
    );
  }

  it("has as many posts as before, at the same height", async () => {
    const user = userEvent.setup();
    renderPages();
    await user.click(await screen.findByRole("button", { name: "Show more" }));
    await screen.findByText("200 listed");
    expect(scrollTo).not.toHaveBeenCalled();

    vi.stubGlobal("scrollY", 1234);
    await user.click(screen.getByRole("link", { name: "Post" }));
    vi.stubGlobal("scrollY", 0);
    await user.click(screen.getByRole("link", { name: "One" }));
    await screen.findByText("200 listed");
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 1234);
  });

  it("keeps a separate place for each list", async () => {
    const user = userEvent.setup();
    renderPages();
    await screen.findByText("100 listed");
    vi.stubGlobal("scrollY", 1234);
    await user.click(screen.getByRole("link", { name: "Two" }));
    await screen.findByText("100 listed");
    expect(scrollTo).not.toHaveBeenCalled();

    vi.stubGlobal("scrollY", 50);
    await user.click(screen.getByRole("link", { name: "One" }));
    await screen.findByText("100 listed");
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 1234);
  });
});
