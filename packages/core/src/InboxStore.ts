import { inject, injectable } from "@needle-di/core";
import { flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { Clock } from "./Clock.ts";
import { findTimeSpan, LAST_WEEK } from "./date-range.ts";
import { Library, type Post, type PostFilter } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";

const WAITING: PostFilter = { unprioritized: true, unfinished: true };
const BATCH_SIZE = 10;

/** New posts were published in the last week. */
export type InboxAge = "new" | "older";

export interface InboxCounts {
  waiting: number;
  /** Posts that will be waiting once their content is ready. */
  pending: number;
  /** Posts that can't be prioritized because their content couldn't be had. */
  failed: number;
}

const NO_POSTS: InboxCounts = { waiting: 0, pending: 0, failed: 0 };

/** The inbox: every post that has no priority yet. Prioritizing a post moves it to the reading list, a batch at a time. */
@injectable()
export class InboxStore {
  @observableRef accessor counts: Record<InboxAge, InboxCounts> = { new: NO_POSTS, older: NO_POSTS };
  /** When the last batch was finished. */
  @observable accessor lastPrioritizedAt: number | null = null;
  /** Whether to ask for a batch prominently, as none has been finished today. */
  @observable accessor isPromptBold = false;
  @observable accessor isLoaded = false;
  readonly asyncStates = {
    load: new AsyncState(),
    pickNewBatch: new AsyncState(),
    pickOlderBatch: new AsyncState(),
    clearLastPrioritized: new AsyncState(),
  };

  private latestRequest = 0;
  private loadedDay: number | null = null;

  constructor(
    private readonly library = inject(Library),
    private readonly clock = inject(Clock),
  ) {}

  /** How many posts the next batch has. */
  batchSizeOf(age: InboxAge): number {
    return Math.min(this.counts[age].waiting, BATCH_SIZE);
  }

  pickStateOf(age: InboxAge): AsyncState {
    return age === "new" ? this.asyncStates.pickNewBatch : this.asyncStates.pickOlderBatch;
  }

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchCounts()));
  }

  /** The prompt is bold again each day, which a page that's left open wouldn't otherwise notice. */
  async loadIfNewDay(): Promise<void> {
    if (this.startOfToday() !== this.loadedDay) await this.load();
  }

  /** The newest posts of that age that are waiting. */
  pickBatch(age: InboxAge): Promise<Outcome<Post[]>> {
    const filter: PostFilter = { ...this.createFilter(age), contentStatus: "ready" };
    return this.pickStateOf(age).run(() => this.library.listPosts(filter, BATCH_SIZE));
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
    const counting = Promise.all([
      this.countByStatus("new"),
      this.countByStatus("older"),
      this.library.findLastPrioritized(),
    ]);
    const [newCounts, olderCounts, lastPrioritizedAt] = yield* mobxFlow(counting);

    if (request !== this.latestRequest) return;
    this.counts = { new: newCounts, older: olderCounts };
    this.lastPrioritizedAt = lastPrioritizedAt;
    this.isPromptBold = lastPrioritizedAt === null || lastPrioritizedAt < startOfToday;
    this.isLoaded = true;
  }

  private async countByStatus(age: InboxAge): Promise<InboxCounts> {
    const filter = this.createFilter(age);
    const [waiting, pending, failed] = await Promise.all([
      this.library.countPosts({ ...filter, contentStatus: "ready" }),
      this.library.countPosts({ ...filter, contentStatus: "pending" }),
      this.library.countPosts({ ...filter, contentStatus: "failed" }),
    ]);
    return { waiting, pending, failed };
  }

  private createFilter(age: InboxAge): PostFilter {
    const { since } = findTimeSpan(LAST_WEEK, this.clock.now());
    return age === "new" ? { ...WAITING, since } : { ...WAITING, before: since };
  }

  private startOfToday(): number {
    return new Date(this.clock.now()).setHours(0, 0, 0, 0);
  }
}
