import { inject, injectable } from "@needle-di/core";
import { observable, observableRef, runInAction } from "mobx";
import { Clock } from "./Clock.ts";
import { FeedStore } from "./FeedStore.ts";
import { Library, type Post } from "./Library.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const LISTED_POSTS = 100;

const RANGE_DAYS = { day: 1, week: 7, month: 30, all: Infinity };

export type PriorityRange = keyof typeof RANGE_DAYS;

/** Clears the priorities chosen within a time range, after showing which posts that affects. */
@injectable()
export class PriorityCleanupStore {
  /** The newest of the posts that would be cleared. */
  @observableRef accessor posts: Post[] = [];
  /** How many would be cleared, including any that aren't listed. */
  @observable accessor total = 0;
  @observable accessor isLoaded = false;

  private since: number | null = null;
  private latestRequest = 0;

  constructor(
    private readonly library = inject(Library),
    private readonly clock = inject(Clock),
    private readonly feeds = inject(FeedStore),
  ) {}

  async load(range: PriorityRange): Promise<void> {
    const request = ++this.latestRequest;
    const since = Math.max(0, this.clock.now() - RANGE_DAYS[range] * DAY_MS);
    const filter = { prioritizedSince: since };
    const [posts, total] = await Promise.all([
      this.library.listPosts(filter, LISTED_POSTS),
      this.library.countPosts(filter),
    ]);
    if (request !== this.latestRequest) return;
    this.since = since;
    runInAction(() => {
      this.posts = posts;
      this.total = total;
      this.isLoaded = true;
    });
  }

  /** Uses the range that's listed, even if another one is still loading. */
  async clear(): Promise<void> {
    if (this.since === null) return;
    await this.library.clearPrioritiesSince(this.since);
    this.feeds.reportPostsChanged();
  }
}
