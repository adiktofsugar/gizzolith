import { cacheMigrations, libraryMigrations } from "../src/migrations.ts";
import { Migrator } from "../src/migrator.ts";
import { FakeSnapshots } from "./fake-snapshots.ts";
import { InMemoryDatabase } from "./in-memory-database.ts";

export async function createMigratedDatabases() {
  const library = new InMemoryDatabase();
  const cache = new InMemoryDatabase();
  await new Migrator(library, libraryMigrations, cache, cacheMigrations, new FakeSnapshots()).migrate();
  return { library, cache };
}
