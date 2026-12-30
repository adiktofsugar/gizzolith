import { inject, injectable } from "@needle-di/core";
import { computed, observable, observableRef, runInAction } from "mobx";
import { Clock } from "./Clock.ts";
import { type DateRange, findTimeSpan, LAST_WEEK } from "./date-range.ts";
import { Library, type Post, type PostFilter } from "./Library.ts";

const WAITING: PostFilter = { unprioritized: true, unfinished: true };
const BATCH_SIZE = 10;

/**
 * The inbox: every post within a date range that has no priority yet. Prioritizing a post moves it to the reading
 * list, a batch at a time.
 */
@injectable()
export class InboxStore {
  /** By when posts were published. Only kept until the app is reloaded, so an unusual range can't hide new posts for long. */
  @observableRef accessor range: DateRange = LAST_WEEK;
  @observable accessor waitingCount = 0;
  /** Posts that will be waiting once their content is ready. */
  @observable accessor pendingCount = 0;
  /** Posts that can't be prioritized because their content couldn't be had. */
  @observable accessor failedCount = 0;
  /** When the last batch was finished. */
  @observable accessor lastPrioritizedAt: number | null = null;
  /** Whether to ask for a batch prominently, as none has been finished today. */
  @observable accessor isPromptBig = false;
  @observable accessor isLoaded = false;

  private latestRequest = 0;
  private loadedDay: number | null = null;

  constructor(
    private readonly library = inject(Library),
    private readonly clock = inject(Clock),
  ) {}

  /** How many posts the next batch has. */
  @computed get batchSize(): number {
    return Math.min(this.waitingCount, BATCH_SIZE);
  }

  async load(): Promise<void> {
    const request = ++this.latestRequest;
    const startOfToday = this.startOfToday();
    this.loadedDay = startOfToday;
    const filter = this.createFilter();
    const [waitingCount, pendingCount, failedCount, lastPrioritizedAt] = await Promise.all([
      this.library.countPosts({ ...filter, contentStatus: "ready" }),
      this.library.countPosts({ ...filter, contentStatus: "pending" }),
      this.library.countPosts({ ...filter, contentStatus: "failed" }),
      this.library.findLastPrioritized(),
    ]);

    if (request !== this.latestRequest) return;
    runInAction(() => {
      this.waitingCount = waitingCount;
      this.pendingCount = pendingCount;
      this.failedCount = failedCount;
      this.lastPrioritizedAt = lastPrioritizedAt;
      this.isPromptBig = lastPrioritizedAt === null || lastPrioritizedAt < startOfToday;
      this.isLoaded = true;
    });
  }

  /** The prompt is big again each day, which a page that's left open wouldn't otherwise notice. */
  async loadIfNewDay(): Promise<void> {
    if (this.startOfToday() !== this.loadedDay) await this.load();
  }

  async setRange(range: DateRange): Promise<void> {
    runInAction(() => (this.range = range));
    await this.load();
  }

  /** The newest posts that are waiting. */
  async pickBatch(): Promise<Post[]> {
    return this.library.listPosts({ ...this.createFilter(), contentStatus: "ready" }, BATCH_SIZE);
  }

  async clearLastPrioritized(): Promise<void> {
    await this.library.clearLastPrioritized();
    await this.load();
  }

  private createFilter(): PostFilter {
    return { ...WAITING, ...findTimeSpan(this.range, this.clock.now()) };
  }

  private startOfToday(): number {
    return new Date(this.clock.now()).setHours(0, 0, 0, 0);
  }
}
