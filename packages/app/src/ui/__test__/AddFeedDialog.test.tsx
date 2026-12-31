import {
  AddFeedStore,
  type ContentCache,
  type ContentQueue,
  FeedStore,
  type Library,
  type LibrarySnapshots,
  type Platform,
  PlatformStore,
  type SharedText,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { act, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { AddFeedDialog } from "../AddFeedDialog.tsx";

describe("AddFeedDialog", () => {
  const find = vi.fn();
  let dialog: AddFeedStore;

  beforeEach(() => {
    find.mockReset();
    const library = {
      listFeeds: async () => [],
      subscribe: async ({ title }: { title: string }) => ({ id: 1, title }),
      markContentOutdated: vi.fn(),
      saveFetchedFeed: vi.fn(),
    } as unknown as Library;
    const contents = { saveFeedContent: async () => [] } as unknown as ContentCache;
    const queue = { start: vi.fn() } as unknown as ContentQueue;
    const fetcher = { find } as unknown as ConstructorParameters<typeof FeedStore>[1];
    const feeds = new FeedStore(library, fetcher, contents, {} as LibrarySnapshots, queue);
    dialog = new AddFeedStore(feeds, {} as SharedText);
    dialog.open();
  });

  function show(platform: Platform = "windows"): void {
    const services = new Map<Token<unknown>, unknown>([
      [AddFeedStore, dialog],
      [PlatformStore, { platform }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <AddFeedDialog />
      </MockServiceProvider>,
    );
  }

  async function submit(address: string): Promise<void> {
    await userEvent.type(screen.getByLabelText("Feed or website address"), address);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
  }

  function findFeed(title: string): void {
    find.mockResolvedValueOnce({ url: `https://${title}.example/feed`, parsed: { title, siteUrl: null, posts: [] } });
  }

  const addressField = () => screen.getByLabelText("Feed or website address");

  it("stays open to say what was added, until another feed replaces it", async () => {
    show();
    findFeed("Alpha");
    await submit("a.example");
    expect(find).toHaveBeenCalledExactlyOnceWith("a.example");
    expect(await screen.findByText("Added Alpha")).toBeTruthy();
    expect(addressField()).toHaveProperty("value", "");

    findFeed("Beta");
    await submit("b.example");
    expect(await screen.findByText("Added Beta")).toBeTruthy();
    expect(screen.queryByText("Added Alpha")).toBeNull();
  });

  it("keeps the address when adding fails, and drops the earlier success", async () => {
    show();
    findFeed("Alpha");
    await submit("a.example");
    await screen.findByText("Added Alpha");
    find.mockRejectedValueOnce(new Error("No feed found"));
    await submit("b.example");
    expect(await screen.findByText("No feed found")).toBeTruthy();
    expect(addressField()).toHaveProperty("value", "b.example");
    expect(screen.queryByText("Added Alpha")).toBeNull();
  });

  it("forgets the result once it's closed", async () => {
    show();
    findFeed("Alpha");
    await submit("a.example");
    await screen.findByText("Added Alpha");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    act(() => dialog.open());
    expect(await screen.findByLabelText("Feed or website address")).toBeTruthy();
    expect(screen.queryByText("Added Alpha")).toBeNull();
  });

  it.each<[Platform, boolean]>([
    ["android", true],
    ["windows", false],
    ["linux", false],
  ])("on %s, mentions sharing: %s", (platform, isMentioned) => {
    show(platform);
    expect(screen.queryByText(/sharing a link/) !== null).toBe(isMentioned);
  });
});
