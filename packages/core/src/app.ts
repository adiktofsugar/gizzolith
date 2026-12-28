import { inject, injectable } from "@needle-di/core";
import { FeedStore } from "./feed-store.ts";
import { Migrator } from "./migrator.ts";
import { LIBRARY_SNAPSHOTS } from "./platform.ts";

@injectable()
export class App {
  constructor(
    private readonly migrator = inject(Migrator),
    private readonly snapshots = inject(LIBRARY_SNAPSHOTS),
    private readonly feeds = inject(FeedStore),
  ) {}

  async start(): Promise<void> {
    await this.migrator.migrate();
    await this.snapshots.takeDaily();
    await this.feeds.load();
  }
}
