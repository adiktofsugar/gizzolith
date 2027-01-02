import { AddFeedStore, FeedStore, PlatformStore } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { FileSaver } from "../../platform/FileSaver.ts";
import { LinkOpener } from "../../platform/LinkOpener.ts";
import { AppLayout } from "../AppLayout.tsx";

function renderLayout(path: string): void {
  const idle = { error: null, clearError: () => {} };
  const asyncStates = { refresh: idle, removeFeed: idle, restoreFeed: idle };
  const services = new Map<Token<unknown>, unknown>([
    [FeedStore, { feeds: [], allFeeds: [], removedFeeds: [], lastCheckedAt: null, asyncStates }],
    [AddFeedStore, {}],
    [FileSaver, {}],
    [LinkOpener, {}],
    [PlatformStore, { platform: "windows" }],
  ]);
  render(
    <MockServiceProvider services={services} path={path}>
      <AppLayout />
    </MockServiceProvider>,
  );
}

describe("AppLayout", () => {
  it("marks only Feeds as active on a feed's page", () => {
    renderLayout("/feeds/1");
    const activeLinks = screen.getAllByRole("link", { current: "page" });
    expect(activeLinks.map((link) => link.textContent)).toEqual(["Feeds"]);
  });

  it("opens a page from the drawer, then closes the drawer", async () => {
    const user = userEvent.setup();
    renderLayout("/somewhere");
    // jsdom's window is wide, which hides the button and its drawer.
    const hidden = true;
    await user.click(screen.getByRole("button", { name: "Pages", hidden }));
    const drawer = screen.getByRole("dialog", { name: "Pages", hidden });
    await user.click(within(drawer).getByRole("link", { name: "Feeds", hidden }));
    expect(screen.queryByRole("dialog", { hidden })).toBeNull();
    expect(screen.getByRole("link", { current: "page" }).textContent).toBe("Feeds");
  });
});
