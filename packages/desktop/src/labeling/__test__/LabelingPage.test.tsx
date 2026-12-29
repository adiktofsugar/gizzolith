import { ContentQueue, LabelingStore, type Library, type Post } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { LabelingPage } from "../LabelingPage.tsx";

function createPost(id: number): Post {
  const post = { id, feedId: 1, feedTitle: "Alpha", url: null, title: `Post ${id}`, author: null, date: 0 };
  return { ...post, excitement: null, lastOpenedAt: null, doneAt: null, readPercent: null, content: null };
}

describe("LabelingPage", () => {
  const setExcitement = vi.fn();
  const user = userEvent.setup();

  beforeEach(() => {
    setExcitement.mockReset();
    const store = new LabelingStore({ setExcitement } as unknown as Library);
    store.start([1, 2, 3, 4].map(createPost), { address: "/" });
    const services = new Map<Token<unknown>, unknown>([
      [LabelingStore, store],
      [ContentQueue, { stateOf: (post: Post) => ({ status: "ready", wordCount: post.id * 1234 }) }],
    ]);
    render(
      <MockServiceProvider services={services} path="/label">
        <LabelingPage />
      </MockServiceProvider>,
    );
  });

  it("labels a post with each key press or click", async () => {
    await user.keyboard("w");
    await screen.findByRole("heading", { name: "Post 2" });
    await user.click(screen.getByRole("button", { name: "Low" }));
    await screen.findByRole("heading", { name: "Post 3" });
    await user.keyboard("{ArrowRight}");
    await screen.findByRole("heading", { name: "Post 4" });
    expect(setExcitement.mock.calls).toEqual([[1, "high"], [2, "low"], [3, "mediocre"]]);
  });

  it("says roughly how long each post is", async () => {
    expect(screen.getByText("About 1,200 words")).toBeTruthy();
    await user.keyboard("w");
    expect(await screen.findByText("About 2,500 words")).toBeTruthy();
  });

  it("labels one post when a key is held down", async () => {
    await user.keyboard("{ArrowUp>5/}");
    await screen.findByRole("heading", { name: "Post 2" });
    expect(setExcitement).toHaveBeenCalledOnce();
  });

  it("reports a failure to save", async () => {
    setExcitement.mockRejectedValue(new Error("The dev server isn't responding"));
    await user.keyboard("{ArrowUp}");
    expect(await screen.findByText("The dev server isn't responding")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Post 1" })).toBeTruthy();
  });
});
