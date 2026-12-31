import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Clock } from "../Clock.ts";
import type { FeedStore } from "../FeedStore.ts";
import { RefreshSchedule } from "../RefreshSchedule.ts";

const MINUTE_MS = 60_000;

describe("RefreshSchedule", () => {
  const refreshAll = vi.fn();
  let feeds: { isRefreshing: boolean; refreshAll: typeof refreshAll };

  beforeEach(() => {
    vi.useFakeTimers();
    refreshAll.mockReset();
    feeds = { isRefreshing: false, refreshAll };
    new RefreshSchedule(feeds as unknown as FeedStore, new Clock()).start();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refreshes at the start, then every 30 minutes", () => {
    expect(refreshAll).toHaveBeenCalledExactlyOnceWith({ retryFailed: false });
    vi.advanceTimersByTime(29 * MINUTE_MS);
    expect(refreshAll).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(MINUTE_MS);
    expect(refreshAll).toHaveBeenCalledTimes(2);
  });

  it("catches up soon after the computer was asleep", () => {
    vi.setSystemTime(Date.now() + 8 * 60 * MINUTE_MS);
    vi.advanceTimersByTime(MINUTE_MS);
    expect(refreshAll).toHaveBeenCalledTimes(2);
  });

  it("waits for a refresh that's already running", () => {
    feeds.isRefreshing = true;
    vi.advanceTimersByTime(30 * MINUTE_MS);
    expect(refreshAll).toHaveBeenCalledTimes(1);
    feeds.isRefreshing = false;
    vi.advanceTimersByTime(MINUTE_MS);
    expect(refreshAll).toHaveBeenCalledTimes(2);
  });
});
