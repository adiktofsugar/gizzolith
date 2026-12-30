import { inject, injectable } from "@needle-di/core";
import { flow, flowResult, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { ContentCache, type ContentUsage } from "./ContentCache.ts";
import { Library } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";

/** How much space saved content takes, and ways to free it. */
@injectable()
export class StorageStore {
  /** Null until it's loaded. */
  @observableRef accessor usage: ContentUsage | null = null;
  readonly asyncStates = {
    load: new AsyncState(),
    emptyCache: new AsyncState(),
    deleteFeedContent: new AsyncState(),
  };

  private latestRequest = 0;

  constructor(
    private readonly contents = inject(ContentCache),
    private readonly library = inject(Library),
  ) {}

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchUsage()));
  }

  emptyCache(): Promise<Outcome<void>> {
    const deleteContent = () => this.contents.deleteAllSiteContent();
    return this.asyncStates.emptyCache.run(() => this.deleteAndMeasure(deleteContent));
  }

  deleteFeedContent(): Promise<Outcome<void>> {
    const deleteContent = async () => {
      // Otherwise feeds would answer that nothing changed, and what they still have would never come back.
      await this.library.forgetValidators();
      await this.contents.deleteAllFeedContent();
    };
    return this.asyncStates.deleteFeedContent.run(() => this.deleteAndMeasure(deleteContent));
  }

  @flow private *fetchUsage() {
    this.latestRequest += 1;
    const request = this.latestRequest;
    const usage = yield* mobxFlow(this.contents.measureUsage());
    if (request !== this.latestRequest) return;
    this.usage = usage;
    this.asyncStates.load.clearError();
  }

  private async deleteAndMeasure(deleteContent: () => Promise<void>): Promise<void> {
    try {
      await deleteContent();
    } finally {
      await flowResult(this.fetchUsage());
    }
  }
}
