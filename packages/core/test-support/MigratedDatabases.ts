import { Migrator } from "../src/Migrator.ts";
import { FakeSnapshots } from "./FakeSnapshots.ts";
import { InMemoryDatabase } from "./InMemoryDatabase.ts";

export class MigratedDatabases {
  readonly library = new InMemoryDatabase();
  readonly cache = new InMemoryDatabase();

  private constructor() {}

  static async create(): Promise<MigratedDatabases> {
    const databases = new MigratedDatabases();
    await new Migrator(databases.library, databases.cache, new FakeSnapshots()).migrate();
    return databases;
  }
}
