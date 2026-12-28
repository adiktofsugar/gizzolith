import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { SqliteFile } from "./sqlite-file.ts";

const DAILY_SNAPSHOTS_KEPT = 7;
const DAILY_NAME = /^library-\d{4}-\d{2}-\d{2}\.db$/;

export class SnapshotFolder {
  constructor(
    private readonly folder: string,
    private readonly library: SqliteFile,
  ) {
    mkdirSync(folder, { recursive: true });
  }

  takeDaily(now: Date): void {
    const day = now.toISOString().slice(0, 10);
    this.take(`library-${day}.db`);
    this.pruneDaily();
  }

  takeBeforeMigration(fromVersion: number, now: Date): void {
    const timestamp = now.toISOString().replace(/[:.]/g, "-");
    this.take(`library-before-v${fromVersion + 1}-${timestamp}.db`);
  }

  private take(name: string): void {
    const path = join(this.folder, name);
    if (existsSync(path)) return;

    // Writing under another name first means a crash can't leave a partial file that looks complete.
    const partialPath = `${path}.partial`;
    rmSync(partialPath, { force: true });
    this.library.copyTo(partialPath);
    renameSync(partialPath, path);
  }

  private pruneDaily(): void {
    const dailyNames = readdirSync(this.folder).filter((name) => DAILY_NAME.test(name));
    const newestFirst = dailyNames.sort().reverse();
    const expired = newestFirst.slice(DAILY_SNAPSHOTS_KEPT);
    for (const name of expired) rmSync(join(this.folder, name));
  }
}
