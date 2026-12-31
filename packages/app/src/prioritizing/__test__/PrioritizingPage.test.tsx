import { AddFeedStore, ContentQueue, PrioritizingStore, type Library, type Post } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { PrioritizingPage } from "../PrioritizingPage.tsx";

function createPost(id: number): Post {
  const post = { id, feedId: 1, feedTitle: "Alpha", url: null, title: `Post ${id}`, author: null, date: 0 };
  return { ...post, priority: null, lastOpenedAt: null, doneAt: null, readPercent: null, content: null };
}

describe("PrioritizingPage", () => {
  const setPriority = vi.fn();
  const user = userEvent.setup();
  const addFeed = { isOpen: false };

  beforeEach(() => {
    setPriority.mockReset();
    addFeed.isOpen = false;
    const store = new PrioritizingStore({ setPriority } as unknown as Library);
    store.start([1, 2, 3, 4].map(createPost));
    const services = new Map<Token<unknown>, unknown>([
      [PrioritizingStore, store],
      [AddFeedStore, addFeed],
      [ContentQueue, { stateOf: (post: Post) => ({ status: "ready", wordCount: post.id * 1234 }) }],
    ]);
    render(
      <MockServiceProvider services={services} path="/prioritize">
        <PrioritizingPage />
      </MockServiceProvider>,
    );
  });

  it("prioritizes a post with each key press or click", async () => {
    await user.keyboard("w");
    await screen.findByRole("heading", { name: "Post 2" });
    await user.click(screen.getByRole("button", { name: "Low" }));
    await screen.findByRole("heading", { name: "Post 3" });
    await user.keyboard("{ArrowRight}");
    await screen.findByRole("heading", { name: "Post 4" });
    expect(setPriority.mock.calls).toEqual([[1, "high"], [2, "low"], [3, "mediocre"]]);
  });

  it("says roughly how long each post is", async () => {
    expect(screen.getByText("About 1,200 words")).toBeTruthy();
    await user.keyboard("w");
    expect(await screen.findByText("About 2,500 words")).toBeTruthy();
  });

  it("prioritizes one post when a key is held down", async () => {
    await user.keyboard("{ArrowUp>5/}");
    await screen.findByRole("heading", { name: "Post 2" });
    expect(setPriority).toHaveBeenCalledOnce();
  });

  it("ignores keys while a shared link's dialog covers it", async () => {
    addFeed.isOpen = true;
    await user.keyboard("w");
    expect(setPriority).not.toHaveBeenCalled();
  });

  it("stays on the post and shows why when saving fails", async () => {
    setPriority.mockRejectedValue(new Error("The disk is full"));
    await user.keyboard("{ArrowUp}");
    expect((await screen.findByRole("alert")).textContent).toContain("The disk is full");
    expect(screen.getByRole("heading", { name: "Post 1" })).toBeTruthy();
  });
});
