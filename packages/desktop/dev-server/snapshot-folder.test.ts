import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { SnapshotFolder } from "./snapshot-folder.ts";
import { SqliteFile } from "./sqlite-file.ts";

let folder: string;
let library: SqliteFile;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feed-reader-snapshots-"));
  library = new SqliteFile(join(folder, "library.db"));
  library.writeBatch([{ sql: "CREATE TABLE feed (url)" }, { sql: "INSERT INTO feed VALUES ('a')" }]);
});

afterEach(() => {
  library.close();
  rmSync(folder, { recursive: true });
});

it("takes one snapshot a day, keeps a week of them, and never prunes pre-migration ones", () => {
  const snapshotFolder = join(folder, "snapshots");
  const snapshots = new SnapshotFolder(snapshotFolder, library);
  snapshots.takeBeforeMigration(1, new Date("2026-11-30T09:00:00Z"));
  for (let day = 1; day <= 9; day++) {
    const date = `2026-12-0${day}`;
    snapshots.takeDaily(new Date(`${date}T08:00:00Z`));
    snapshots.takeDaily(new Date(`${date}T20:00:00Z`));
  }

  const names = readdirSync(snapshotFolder).sort();
  const dailyNames = names.filter((name) => !name.includes("before"));
  expect(dailyNames).toHaveLength(7);
  expect(dailyNames[0]).toBe("library-2026-12-03.db");
  expect(names.filter((name) => name.includes("before-v2"))).toHaveLength(1);
});

it("produces a snapshot that opens with the data in it", () => {
  const snapshotFolder = join(folder, "snapshots");
  new SnapshotFolder(snapshotFolder, library).takeDaily(new Date("2026-12-01T00:00:00Z"));
  const copy = new SqliteFile(join(snapshotFolder, "library-2026-12-01.db"));
  expect(copy.query("SELECT url FROM feed")).toEqual([{ url: "a" }]);
  copy.close();
});
