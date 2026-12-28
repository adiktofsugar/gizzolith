import type { LibrarySnapshots } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { DevServerClient } from "./dev-server-client.ts";

@injectable()
export class DevServerSnapshots implements LibrarySnapshots {
  constructor(private readonly client = inject(DevServerClient)) {}

  async takeDaily(): Promise<void> {
    await this.client.post("/api/snapshots/daily");
  }

  async takeBeforeMigration(fromVersion: number): Promise<void> {
    await this.client.post("/api/snapshots/before-migration", { fromVersion });
  }
}
