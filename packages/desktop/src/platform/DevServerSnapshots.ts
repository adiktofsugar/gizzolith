import type { LibrarySnapshots } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { DevServerClient } from "./DevServerClient.ts";

@injectable()
export class DevServerSnapshots implements LibrarySnapshots {
  constructor(private readonly client = inject(DevServerClient)) {}

  async takeDaily(): Promise<void> {
    await this.client.api.snapshots.daily.$post();
  }

  async takeBeforeMigration(fromVersion: number): Promise<void> {
    await this.client.api.snapshots["before-migration"].$post({ json: { fromVersion } });
  }
}
