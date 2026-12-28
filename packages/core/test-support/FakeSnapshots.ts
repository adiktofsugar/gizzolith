import type { LibrarySnapshots } from "../src/LibrarySnapshots.ts";

export class FakeSnapshots implements LibrarySnapshots {
  dailyCount = 0;
  readonly migratedFrom: number[] = [];

  async takeDaily(): Promise<void> {
    this.dailyCount += 1;
  }

  async takeBeforeMigration(fromVersion: number): Promise<void> {
    this.migratedFrom.push(fromVersion);
  }
}
