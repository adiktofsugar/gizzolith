import { inject, injectable } from "@needle-di/core";
import { ContentCache } from "./ContentCache.ts";
import { ContentQueue } from "./ContentQueue.ts";
import { FeedStore } from "./FeedStore.ts";
import { LibrarySnapshots } from "./LibrarySnapshots.ts";
import { Migrator } from "./Migrator.ts";

@injectable()
export class App {
  constructor(
    private readonly migrator = inject(Migrator),
    private readonly snapshots = inject(LibrarySnapshots),
    private readonly contents = inject(ContentCache),
    private readonly feeds = inject(FeedStore),
    private readonly queue = inject(ContentQueue),
  ) {}

  async start(): Promise<void> {
    await this.migrator.migrate();
    await this.contents.moveOldBodies();
    await this.snapshots.takeDaily();
    const loading = await this.feeds.load();
    if (!loading.isOk) throw loading.error;
    await this.queue.start({ retryFailed: false });
  }
}
