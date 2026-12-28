import { inject, injectable } from "@needle-di/core";
import { FeedStore } from "./FeedStore.ts";
import { LibrarySnapshots } from "./LibrarySnapshots.ts";
import { Migrator } from "./Migrator.ts";

@injectable()
export class App {
  constructor(
    private readonly migrator = inject(Migrator),
    private readonly snapshots = inject(LibrarySnapshots),
    private readonly feeds = inject(FeedStore),
  ) {}

  async start(): Promise<void> {
    await this.migrator.migrate();
    await this.snapshots.takeDaily();
    await this.feeds.load();
  }
}
