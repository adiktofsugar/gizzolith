import { FeedStore } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { RefreshStatus } from "../RefreshStatus.tsx";

const MINUTE_MS = 60_000;

describe("RefreshStatus", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the time since the last check current", () => {
    const feeds = { feeds: [{ id: 1 }], refreshProgress: null, lastCheckedAt: Date.now() - 20 * MINUTE_MS };
    const services = new Map<Token<unknown>, unknown>([[FeedStore, feeds]]);
    render(
      <MockServiceProvider services={services}>
        <RefreshStatus />
      </MockServiceProvider>,
    );
    expect(screen.getByText("Last checked 20 minutes ago")).toBeTruthy();
    act(() => vi.advanceTimersByTime(5 * MINUTE_MS));
    expect(screen.getByText("Last checked 25 minutes ago")).toBeTruthy();
  });
});
