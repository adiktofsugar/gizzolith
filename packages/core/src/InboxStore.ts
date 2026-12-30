import { inject, injectable } from "@needle-di/core";
import { action, computed, flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { Clock } from "./Clock.ts";
import { type DateRange, findTimeSpan, LAST_WEEK } from "./date-range.ts";
import { Library, type Post, type PostFilter } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";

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
  readonly asyncStates = {
    load: new AsyncState(),
    setRange: new AsyncState(),
    pickBatch: new AsyncState(),
    clearLastPrioritized: new AsyncState(),
  };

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

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchCounts()));
  }

  /** The prompt is big again each day, which a page that's left open wouldn't otherwise notice. */
  async loadIfNewDay(): Promise<void> {
    if (this.startOfToday() !== this.loadedDay) await this.load();
  }

  @action setRange(range: DateRange): Promise<Outcome<void>> {
    this.range = range;
    return this.asyncStates.setRange.run(() => flowResult(this.fetchCounts()));
  }

  /** The newest posts that are waiting. */
  pickBatch(): Promise<Outcome<Post[]>> {
    const filter: PostFilter = { ...this.createFilter(), contentStatus: "ready" };
    return this.asyncStates.pickBatch.run(() => this.library.listPosts(filter, BATCH_SIZE));
  }

  clearLastPrioritized(): Promise<Outcome<void>> {
    return this.asyncStates.clearLastPrioritized.run(async () => {
      await this.library.clearLastPrioritized();
      await flowResult(this.fetchCounts());
    });
  }

  @flow private *fetchCounts() {
    this.latestRequest += 1;
    const request = this.latestRequest;
    const startOfToday = this.startOfToday();
    this.loadedDay = startOfToday;
    const filter = this.createFilter();
    const counting = Promise.all([
      this.library.countPosts({ ...filter, contentStatus: "ready" }),
      this.library.countPosts({ ...filter, contentStatus: "pending" }),
      this.library.countPosts({ ...filter, contentStatus: "failed" }),
      this.library.findLastPrioritized(),
    ]);
    const [waitingCount, pendingCount, failedCount, lastPrioritizedAt] = yield* mobxFlow(counting);

    if (request !== this.latestRequest) return;
    this.waitingCount = waitingCount;
    this.pendingCount = pendingCount;
    this.failedCount = failedCount;
    this.lastPrioritizedAt = lastPrioritizedAt;
    this.isPromptBig = lastPrioritizedAt === null || lastPrioritizedAt < startOfToday;
    this.isLoaded = true;
    // Either operation brings the counts up to date.
    this.asyncStates.load.clearError();
    this.asyncStates.setRange.clearError();
  }

  private createFilter(): PostFilter {
    return { ...WAITING, ...findTimeSpan(this.range, this.clock.now()) };
  }

  private startOfToday(): number {
    return new Date(this.clock.now()).setHours(0, 0, 0, 0);
  }
}
