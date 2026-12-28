import { beforeEach, describe, expect, it } from "vitest";
import { FakeSnapshots } from "../test-support/fake-snapshots.ts";
import { InMemoryDatabase } from "../test-support/in-memory-database.ts";
import type { Migrations } from "./migrations.ts";
import { Migrator } from "./migrator.ts";

const FIRST = ["CREATE TABLE a (x)"];
const SECOND = ["CREATE TABLE b (x)"];

describe("Migrator", () => {
  let library: InMemoryDatabase;
  let cache: InMemoryDatabase;
  let snapshots: FakeSnapshots;

  beforeEach(() => {
    library = new InMemoryDatabase();
    cache = new InMemoryDatabase();
    snapshots = new FakeSnapshots();
  });

  function createMigrator(libraryMigrations: Migrations, cacheMigrations: Migrations = []): Migrator {
    return new Migrator(library, libraryMigrations, cache, cacheMigrations, snapshots);
  }

  it("takes a snapshot only when the library has data to protect", async () => {
    await createMigrator([FIRST], [FIRST]).migrate();
    await createMigrator([FIRST], [FIRST, SECOND]).migrate();
    expect(snapshots.migratedFrom).toEqual([]);

    await createMigrator([FIRST, SECOND], [FIRST, SECOND]).migrate();
    expect(snapshots.migratedFrom).toEqual([1]);
  });

  it("leaves the database untouched when a migration fails", async () => {
    await expect(createMigrator([["CREATE TABLE a (x)", "nonsense"]]).migrate()).rejects.toThrow();
    expect(await library.query("SELECT name FROM sqlite_schema")).toEqual([]);
  });

  it("copes with two devices migrating at once", async () => {
    const migrations = [FIRST, SECOND];
    await Promise.all([createMigrator(migrations).migrate(), createMigrator(migrations).migrate()]);
    expect(await library.query("PRAGMA user_version")).toEqual([{ user_version: 2 }]);
  });

  it("refuses a database from a newer app", async () => {
    await createMigrator([FIRST, SECOND]).migrate();
    await expect(createMigrator([FIRST]).migrate()).rejects.toThrow("only knows version 1");
  });
});
