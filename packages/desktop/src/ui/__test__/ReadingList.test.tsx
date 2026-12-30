import { ContentQueue, FeedStore, type Library, type Post, PostEditor, type PostFilter, PostListStore, PostListStoreFactory } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { observable, runInAction } from "mobx";
import { expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { ReadingList } from "../ReadingList.tsx";

function samplePost(id: number, title: string, priority: Post["priority"]): Post {
  return {
    id,
    feedId: 7,
    feedTitle: "Alpha",
    url: null,
    title,
    author: `Author of ${title}`,
    date: 0,
    priority,
    lastOpenedAt: null,
    doneAt: null,
    readPercent: null,
    content: { status: "ready", source: "feed", wordCount: 1, problem: null },
  };
}

it("clears the priority of the posts selected by clicking their rows, across lists", async () => {
  const user = userEvent.setup();
  let posts = [samplePost(1, "One", "high"), samplePost(2, "Two", "low"), samplePost(3, "Three", "low")];
  const listPosts = async ({ priority }: PostFilter) => posts.filter((post) => post.priority === priority);
  const feeds = observable({ revision: 0 });
  const clearPriorities = vi.fn(async (ids: number[]) => {
    posts = posts.filter((post) => !ids.includes(post.id));
    runInAction(() => (feeds.revision += 1));
  });
  const services = new Map<Token<unknown>, unknown>([
    [FeedStore, feeds],
    [ContentQueue, { stateOf: (post: Post) => post.content, moveToFront: vi.fn() }],
    [PostEditor, { clearPriorities }],
    [PostListStoreFactory, { create: () => new PostListStore({ listPosts } as unknown as Library) }],
  ]);
  render(
    <MockServiceProvider services={services}>
      <ReadingList />
    </MockServiceProvider>,
  );

  await user.click(await screen.findByText("Author of One"));
  await user.click(screen.getByRole("checkbox", { name: "Select: Two" }));
  await user.click(screen.getByText("Author of Three"));
  await user.click(screen.getByText("Author of Three"));
  expect(screen.getAllByText("2 selected")).toHaveLength(2);

  await user.click(screen.getAllByRole("button", { name: "Clear priority" })[1]!);
  expect(clearPriorities).toHaveBeenCalledExactlyOnceWith([1, 2]);
  expect(await screen.findAllByText("Select posts to clear their priority")).toHaveLength(2);
  expect(screen.queryByText("One")).toBeNull();
  expect(screen.getByText("Three")).toBeTruthy();
});
