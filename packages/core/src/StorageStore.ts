import { inject, injectable } from "@needle-di/core";
import { observableRef, runInAction } from "mobx";
import { ContentCache, type ContentUsage } from "./ContentCache.ts";
import { Library } from "./Library.ts";

/** How much space saved content takes, and ways to free it. */
@injectable()
export class StorageStore {
  /** Null until it's loaded. */
  @observableRef accessor usage: ContentUsage | null = null;

  private latestRequest = 0;

  constructor(
    private readonly contents = inject(ContentCache),
    private readonly library = inject(Library),
  ) {}

  async load(): Promise<void> {
    const request = ++this.latestRequest;
    const usage = await this.contents.measureUsage();
    if (request !== this.latestRequest) return;
    runInAction(() => {
      this.usage = usage;
    });
  }

  async emptyCache(): Promise<void> {
    await this.deleteAndMeasure(() => this.contents.deleteAllSiteContent());
  }

  async deleteFeedContent(): Promise<void> {
    await this.deleteAndMeasure(async () => {
      // Otherwise feeds would answer that nothing changed, and what they still have would never come back.
      await this.library.forgetValidators();
      await this.contents.deleteAllFeedContent();
    });
  }

  private async deleteAndMeasure(deleteContent: () => Promise<void>): Promise<void> {
    try {
      await deleteContent();
    } finally {
      await this.load();
    }
  }
}
