import {
  type Feed,
  FeedStore,
  type Library,
  type Platform,
  PlatformStore,
  type PostTitle,
  SearchStore,
} from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { act, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { SearchButton } from "../SearchButton.tsx";
import { SearchDialog } from "../SearchDialog.tsx";
import { searchDialog } from "../search-dialog.ts";

const GARDEN = { id: 1, title: "Garden Notes" } as Feed;
const COMPOST: PostTitle = { id: 10, feedId: 1, feedTitle: "Garden Notes", title: "Compost basics", date: 0 };
const ROSES: PostTitle = { id: 11, feedId: 1, feedTitle: "Garden Notes", title: "Pruning roses", date: 0 };

function CurrentLocation() {
  const { pathname, state } = useLocation();
  return <output>{JSON.stringify({ pathname, state })}</output>;
}

describe("SearchDialog", () => {
  const listPostTitles = vi.fn<Library["listPostTitles"]>();

  beforeEach(() => {
    listPostTitles.mockReset();
    listPostTitles.mockResolvedValue([COMPOST, ROSES]);
  });

  // The dialog's open state outlives a test's components.
  afterEach(() => act(() => searchDialog.close()));

  function show(path = "/", platform: Platform = "windows"): void {
    const feeds = { feeds: [GARDEN], revision: 0 } as unknown as FeedStore;
    const search = new SearchStore({ listPostTitles } as unknown as Library, feeds);
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, feeds],
      [SearchStore, search],
      [PlatformStore, { platform }],
    ]);
    render(
      <MockServiceProvider services={services} path={path}>
        <SearchButton />
        <SearchDialog />
        <CurrentLocation />
      </MockServiceProvider>,
    );
  }

  async function searchFor(query: string): Promise<void> {
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await userEvent.type(await screen.findByLabelText("Search feeds and post titles"), query);
  }

  const currentLocation = () => JSON.parse(document.querySelector("output")!.textContent);

  it.each<[Platform, string]>([
    ["windows", "Ctrl K"],
    ["linux", "Ctrl K"],
    ["android", ""],
  ])("on %s, marks the button with the shortcut: %s", (platform, shortcut) => {
    show("/", platform);
    expect(screen.getByRole("button", { name: "Search" }).textContent).toBe(shortcut);
  });

  it("says which results are feeds and which are posts", async () => {
    show();
    await searchFor("garden");
    expect(await screen.findByRole("button", { name: /^Garden Notes.*Feed$/ })).toBeTruthy();
    await userEvent.clear(screen.getByLabelText("Search feeds and post titles"));
    await userEvent.type(screen.getByLabelText("Search feeds and post titles"), "compots");
    expect(await screen.findByRole("button", { name: /^Compost basics.*Garden Notes.*Post$/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Feed$/ })).toBeNull();
  });

  it("opens the best match with Enter, even after the results have changed", async () => {
    show("/history");
    await searchFor("o");
    await userEvent.type(screen.getByLabelText("Search feeds and post titles"), "{Backspace}roses{Enter}");
    expect(currentLocation()).toEqual({ pathname: "/display/1/11", state: { listAddress: "/history" } });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("opens a feed that's clicked", async () => {
    show();
    await searchFor("garden");
    await userEvent.click(await screen.findByRole("button", { name: /Feed$/ }));
    expect(currentLocation().pathname).toBe("/feeds/1");
  });

  it("doesn't lead back to a post that search was opened from", async () => {
    show("/display/1/10");
    await searchFor("roses{Enter}");
    expect(currentLocation()).toEqual({ pathname: "/display/1/11", state: { listAddress: "/" } });
  });

  it("says when nothing matches", async () => {
    show();
    await searchFor("zebra");
    expect((await screen.findByText("No feeds or posts match “zebra”")).role).toBe("status");
  });

  it("can try again after failing to load posts", async () => {
    listPostTitles.mockRejectedValueOnce(new Error("Disk error"));
    show();
    await searchFor("roses");
    expect(await screen.findByText("Disk error")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^Pruning roses/ })).toBeTruthy();
  });
});
