import { inject, injectable } from "@needle-di/core";
import { Clock } from "./Clock.ts";
import { FeedStore } from "./FeedStore.ts";

const REFRESH_INTERVAL_MS = 30 * 60_000;
const DUE_CHECK_MS = 60_000;

/** Refreshes every feed when the app starts, and regularly while it's open. */
@injectable()
export class RefreshSchedule {
  private lastStartedAt: number | null = null;

  constructor(
    private readonly feeds = inject(FeedStore),
    private readonly clock = inject(Clock),
  ) {}

  start(): void {
    this.refreshIfDue();
    // A single long timer would be late after the computer sleeps.
    setInterval(() => this.refreshIfDue(), DUE_CHECK_MS);
  }

  private refreshIfDue(): void {
    const now = this.clock.now();
    const isDue = this.lastStartedAt === null || now - this.lastStartedAt >= REFRESH_INTERVAL_MS;
    if (!isDue || this.feeds.isRefreshing) return;
    this.lastStartedAt = now;
    // Posts are only retried a few times, which shouldn't be used up while nobody is looking.
    void this.feeds.refreshAll({ retryFailed: false });
  }
}
