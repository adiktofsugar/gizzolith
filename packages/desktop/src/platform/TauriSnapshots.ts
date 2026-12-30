import type { LibrarySnapshots } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { TauriCommands } from "./TauriCommands.ts";

@injectable()
export class TauriSnapshots implements LibrarySnapshots {
  constructor(private readonly commands = inject(TauriCommands)) {}

  async takeDaily(): Promise<void> {
    await this.commands.run("take_daily_snapshot");
  }

  async takeBeforeMigration(fromVersion: number): Promise<void> {
    await this.commands.run("take_snapshot_before_migration", { fromVersion });
  }
}
