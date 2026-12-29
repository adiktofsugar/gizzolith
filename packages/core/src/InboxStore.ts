import { inject, injectable } from "@needle-di/core";
import { observable, observableRef, runInAction } from "mobx";
import { Clock } from "./Clock.ts";
import { Library, type Post, type PostFilter } from "./Library.ts";

const TO_LABEL: PostFilter = { unlabeled: true, unfinished: true };
const DAILY_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExtraSession {
  source: "week" | "month" | "random";
  posts: Post[];
}

/** The few recent posts to label today, and what else could be labeled once they're done. */
@injectable()
export class InboxStore {
  @observableRef accessor posts: Post[] = [];
  /** Only filled once the inbox is clear, and only with sessions that have posts. */
  @observableRef accessor extraSessions: ExtraSession[] = [];
  @observable accessor isLoaded = false;

  private latestRequest = 0;

  constructor(
    private readonly library = inject(Library),
    private readonly clock = inject(Clock),
  ) {}

  async load(): Promise<void> {
    const request = ++this.latestRequest;
    const posts = await this.findInbox();
    const extraSessions = posts.length === 0 ? await this.findExtraSessions() : [];

    if (request !== this.latestRequest) return;
    runInAction(() => {
      this.posts = posts;
      this.extraSessions = extraSessions;
      this.isLoaded = true;
    });
  }

  private async findInbox(): Promise<Post[]> {
    const startOfToday = new Date(this.clock.now()).setHours(0, 0, 0, 0);
    const sortedToday = await this.library.countSortedSince(startOfToday);
    // Without this, each post dealt with would let another in and the inbox would never clear.
    const remaining = DAILY_LIMIT - sortedToday;
    if (remaining <= 0) return [];
    return this.library.listPosts({ ...TO_LABEL, since: this.daysAgo(7) }, remaining);
  }

  private async findExtraSessions(): Promise<ExtraSession[]> {
    const weekAgo = this.daysAgo(7);
    const monthAgo = this.daysAgo(30);
    const [week, month, random] = await Promise.all([
      this.library.listPosts({ ...TO_LABEL, since: weekAgo }, DAILY_LIMIT),
      this.library.listPosts({ ...TO_LABEL, since: monthAgo, before: weekAgo }, DAILY_LIMIT),
      this.library.pickRandomPosts({ ...TO_LABEL }, DAILY_LIMIT),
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
