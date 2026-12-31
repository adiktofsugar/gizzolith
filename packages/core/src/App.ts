import { inject, injectable } from "@needle-di/core";
import { AddFeedStore } from "./AddFeedStore.ts";
import { ContentQueue } from "./ContentQueue.ts";
import { FeedStore } from "./FeedStore.ts";
import { LibrarySnapshots } from "./LibrarySnapshots.ts";
import { Migrator } from "./Migrator.ts";
import { RefreshSchedule } from "./RefreshSchedule.ts";

@injectable()
export class App {
  constructor(
    private readonly migrator = inject(Migrator),
    private readonly snapshots = inject(LibrarySnapshots),
    private readonly feeds = inject(FeedStore),
    private readonly queue = inject(ContentQueue),
    private readonly addFeed = inject(AddFeedStore),
    private readonly refreshSchedule = inject(RefreshSchedule),
  ) {}

  async start(): Promise<void> {
    await this.migrator.migrate();
    await this.snapshots.takeDaily();
    const loading = await this.feeds.load();
    if (!loading.isOk) throw loading.error;
    await this.queue.start({ retryFailed: false });
    this.refreshSchedule.start();
    // Not awaited, because adding a feed can take a while and the dialog shows how it goes.
    void this.addFeed.startReceiving();
  }
}
