import {
  AsyncState,
  ContentQueue,
  FeedStore,
  FrontPageFilterStore,
  type Library,
  ListPageScrollStore,
  PostOpeningStore,
  type Post,
  PostEditor,
  PostListStore,
  PostListStoreFactory,
  type Priority,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { observable, runInAction } from "mobx";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { FrontPage } from "../FrontPage.tsx";

function samplePost(id: number, title: string, priority: Priority): Post {
  return {
    id,
    feedId: 7,
    feedTitle: "Alpha",
    url: null,
    title,
    author: null,
    date: Date.parse("2026-12-01T12:00:00Z"),
    priority,
    lastOpenedAt: null,
    doneAt: null,
    readPercent: null,
    content: { status: "ready", source: "feed", wordCount: 1, problem: null },
  };
}

describe("FrontPage", () => {
  const loadPostOpenings = vi.fn();
  let posts: Post[];

  beforeEach(() => {
    loadPostOpenings.mockReset();
    posts = [samplePost(1, "Small", "low"), samplePost(2, "Big", "high"), samplePost(3, "Medium", "mediocre")];
  });

  function renderPage(): void {
    const feeds = observable({ revision: 0 });
    const library = { listPosts: async () => posts } as unknown as Library;
    const setPriority = async (postId: number, priority: Priority) => {
      posts = posts.map((post) => (post.id === postId ? { ...post, priority } : post));
      runInAction(() => (feeds.revision += 1));
    };
    const postOpenings = new Map([[1, "Small opening"], [2, "Big opening"]]);
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, feeds],
      [FrontPageFilterStore, { postFilter: {}, isActive: false }],
      [ContentQueue, { finishedCount: 0, stateOf: (post: Post) => post.content, moveToFront: vi.fn() }],
      [PostOpeningStore, { postOpenings, load: loadPostOpenings, asyncStates: { load: new AsyncState() } }],
      [PostEditor, { setPriority }],
      [ListPageScrollStore, new ListPageScrollStore()],
      [PostListStoreFactory, { create: () => new PostListStore(library) }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <FrontPage />
      </MockServiceProvider>,
    );
  }

  function isUsable(element: HTMLElement): boolean {
    return element.closest("[inert]") === null;
  }

  it("keeps every priority in one list, in order, with opening lines for the highest", async () => {
    renderPage();
    const headlines = await screen.findAllByRole("heading", { level: 3 });
    expect(headlines.map((headline) => headline.textContent)).toEqual(["Small", "Big", "Medium"]);
    expect(screen.getByText("Big opening")).toBeTruthy();
    expect(screen.queryByText("Small opening")).toBeNull();
    expect(loadPostOpenings).toHaveBeenLastCalledWith([posts[1]]);
  });

  it("shows a story's actions, and hides them again", async () => {
    const user = userEvent.setup();
    renderPage();
    const show = await screen.findByRole("button", { name: "Show actions: Big" });
    const done = screen.getByRole("button", { name: "Done: Big" });
    expect([isUsable(show), isUsable(done)]).toEqual([true, false]);

    await user.click(show);
    expect([isUsable(show), isUsable(done)]).toEqual([false, true]);
    expect(isUsable(screen.getByRole("button", { name: "Done: Small" }))).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Hide actions: Big" }));

    await user.click(screen.getByRole("button", { name: "Hide actions: Big" }));
    expect([isUsable(show), isUsable(done)]).toEqual([true, false]);
    expect(document.activeElement).toBe(show);
  });

  it("keeps a story's actions open, and its typeface, when its priority changes", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Show actions: Small" }));
    const headline = screen.getByRole("heading", { name: "Small" });
    const { fontFamily } = headline.style;
    expect(fontFamily).not.toBe("");

    const raise = screen.getByRole("button", { name: "Raise priority: Small" });
    await user.click(raise);
    const story = headline.closest("li")!;
    await waitFor(() => expect(story.dataset.priority).toBe("mediocre"));
    await user.click(raise);
    await waitFor(() => expect(story.dataset.priority).toBe("high"));
    expect(isUsable(raise)).toBe(true);
    expect(screen.getByRole("heading", { name: "Small" }).style.fontFamily).toBe(fontFamily);
  });
});
