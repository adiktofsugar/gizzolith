import { FeedStore, PlatformStore } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { LinkOpener } from "../../platform/LinkOpener.ts";
import { AppLayout } from "../AppLayout.tsx";

describe("AppLayout", () => {
  it("marks only Feeds as active on a feed's page", () => {
    const idle = { error: null, clearError: () => {} };
    const asyncStates = { refresh: idle, removeFeed: idle, restoreFeed: idle };
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { feeds: [], allFeeds: [], lastCheckedAt: null, asyncStates }],
      [LinkOpener, {}],
      [PlatformStore, { platform: "windows" }],
    ]);
    render(
      <MockServiceProvider services={services} path="/feeds/1">
        <AppLayout />
      </MockServiceProvider>,
    );
    const activeLinks = screen.getAllByRole("link", { current: "page" });
    expect(activeLinks.map((link) => link.textContent)).toEqual(["Feeds"]);
  });
});
