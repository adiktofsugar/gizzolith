import { inject, injectable } from "@needle-di/core";
import { observable, observableRef, runInAction } from "mobx";
import { Clock } from "./Clock.ts";
import { Library, type Post, type PostFilter } from "./Library.ts";

const UNSORTED: PostFilter = { unprioritized: true, unfinished: true };
const TO_PRIORITIZE: PostFilter = { ...UNSORTED, contentStatus: "ready" };
const DAILY_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExtraSession {
  source: "week" | "month" | "random";
  posts: Post[];
}

/** The few recent posts to prioritize today, and what else could be prioritized once they're done. */
@injectable()
export class InboxStore {
  @observableRef accessor posts: Post[] = [];
  /** Only filled once the inbox is clear, and only with sessions that have posts. */
  @observableRef accessor extraSessions: ExtraSession[] = [];
  /** Recent posts that will need a priority once their content is ready. */
  @observable accessor pendingCount = 0;
  /** Recent posts that can't be prioritized because their content couldn't be had. */
  @observable accessor failedCount = 0;
  @observable accessor isLoaded = false;

  private latestRequest = 0;

  constructor(
    private readonly library = inject(Library),
    private readonly clock = inject(Clock),
  ) {}

  async load(): Promise<void> {
    const request = ++this.latestRequest;
    const recent = { ...UNSORTED, since: this.daysAgo(7) };
    const [remaining, pendingCount, failedCount] = await Promise.all([
      this.countRemainingToday(),
      this.library.countPosts({ ...recent, contentStatus: "pending" }),
      this.library.countPosts({ ...recent, contentStatus: "failed" }),
    ]);
    const posts = remaining > 0 ? await this.library.listPosts({ ...recent, ...TO_PRIORITIZE }, remaining) : [];
    const extraSessions = posts.length === 0 ? await this.findExtraSessions() : [];

    if (request !== this.latestRequest) return;
    runInAction(() => {
      this.posts = posts;
      this.extraSessions = extraSessions;
      // Once enough posts are prioritized for today, the rest can wait.
      this.pendingCount = remaining > 0 ? pendingCount : 0;
      this.failedCount = failedCount;
      this.isLoaded = true;
    });
  }

  private async countRemainingToday(): Promise<number> {
    const startOfToday = new Date(this.clock.now()).setHours(0, 0, 0, 0);
    const sortedToday = await this.library.countSortedSince(startOfToday);
    // Without this, each post dealt with would let another in and the inbox would never clear.
    return DAILY_LIMIT - sortedToday;
  }

  private async findExtraSessions(): Promise<ExtraSession[]> {
    const weekAgo = this.daysAgo(7);
    const monthAgo = this.daysAgo(30);
    const [week, month, random] = await Promise.all([
      this.library.listPosts({ ...TO_PRIORITIZE, since: weekAgo }, DAILY_LIMIT),
      this.library.listPosts({ ...TO_PRIORITIZE, since: monthAgo, before: weekAgo }, DAILY_LIMIT),
      this.library.pickRandomPosts({ ...TO_PRIORITIZE }, DAILY_LIMIT),
    ]);
    const sessions: ExtraSession[] = [
      { source: "week", posts: week },
      { source: "month", posts: month },
      { source: "random", posts: random },
    ];
    return sessions.filter((session) => session.posts.length > 0);
  }

  private daysAgo(days: number): number {
    return this.clock.now() - days * DAY_MS;
  }
}
