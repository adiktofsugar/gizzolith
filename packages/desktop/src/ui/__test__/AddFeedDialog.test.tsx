import {
  type ContentCache,
  type ContentQueue,
  FeedStore,
  type Library,
  type LibrarySnapshots,
} from "@feed-reader/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { AddFeedDialog } from "../AddFeedDialog.tsx";

describe("AddFeedDialog", () => {
  const find = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    find.mockReset();
    onClose.mockReset();
    const library = {
      listFeeds: async () => [],
      subscribe: async ({ title }: { title: string }) => ({ id: 1, title }),
      markContentOutdated: vi.fn(),
      saveFetchedFeed: vi.fn(),
    } as unknown as Library;
    const contents = { saveFeedContent: async () => [] } as unknown as ContentCache;
    const queue = { start: vi.fn() } as unknown as ContentQueue;
    const fetcher = { find } as unknown as ConstructorParameters<typeof FeedStore>[1];
    const store = new FeedStore(library, fetcher, contents, {} as LibrarySnapshots, queue);
    render(
      <MockServiceProvider services={new Map([[FeedStore, store]])}>
        <AddFeedDialog opened onClose={onClose} />
      </MockServiceProvider>,
    );
  });

  async function submit(address: string): Promise<void> {
    await userEvent.type(screen.getByLabelText("Feed or website address"), address);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
  }

  it("adds the address and closes", async () => {
    find.mockResolvedValue({ url: "https://a.example/feed", parsed: { title: "Alpha", siteUrl: null, posts: [] } });
    await submit("a.example");
    expect(find).toHaveBeenCalledExactlyOnceWith("a.example");
    expect(await screen.findByText("Added Alpha")).toBeTruthy();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open and keeps the address when adding fails", async () => {
    find.mockRejectedValue(new Error("No feed found"));
    await submit("a.example");
    expect(await screen.findByText("No feed found")).toBeTruthy();
    expect(screen.getByLabelText("Feed or website address")).toHaveProperty("value", "a.example");
    expect(onClose).not.toHaveBeenCalled();
  });
});
