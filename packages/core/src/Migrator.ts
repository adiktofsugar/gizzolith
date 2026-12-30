import { inject, injectable } from "@needle-di/core";
import { CacheDatabase, type Database, LibraryDatabase } from "./Database.ts";
import { LibrarySnapshots } from "./LibrarySnapshots.ts";
import { CACHE_MIGRATIONS, LIBRARY_MIGRATIONS, type Migrations } from "./migrations.ts";

@injectable()
export class Migrator {
  constructor(
    private readonly library = inject(LibraryDatabase),
    private readonly cache = inject(CacheDatabase),
    private readonly snapshots = inject(LibrarySnapshots),
    private readonly libraryMigrations = LIBRARY_MIGRATIONS,
    private readonly cacheMigrations = CACHE_MIGRATIONS,
  ) {}

  async migrate(): Promise<void> {
    await this.upgradeSchema(this.library, this.libraryMigrations, (fromVersion) =>
      this.snapshots.takeBeforeMigration(fromVersion),
    );
    await this.upgradeSchema(this.cache, this.cacheMigrations);
  }

  private async upgradeSchema(
    database: Database,
    migrations: Migrations,
    beforeUpgrade?: (fromVersion: number) => Promise<void>,
  ): Promise<void> {
    const startVersion = await this.readVersion(database);
    const latestVersion = migrations.length;

    if (startVersion > latestVersion) {
      throw new Error(`Database is version ${startVersion}, but this app only knows version ${latestVersion}`);
    }
    if (startVersion === latestVersion) return;

    const hasExistingData = startVersion > 0;
    if (hasExistingData) await beforeUpgrade?.(startVersion);

    for (let version = startVersion; version < latestVersion; version += 1) {
      const schemaChanges = migrations[version]!.map((sql) => ({ sql }));
      const nextVersion = version + 1;
      try {
        await database.batch([...schemaChanges, { sql: `PRAGMA user_version = ${nextVersion}` }]);
      } catch (error) {
        // Two devices opening the app at once race to migrate. The loser's transaction rolls back harmlessly.
        const migratedElsewhere = (await this.readVersion(database)) >= nextVersion;
        if (!migratedElsewhere) throw error;
      }
    }
  }

  private async readVersion(database: Database): Promise<number> {
    const rows = await database.query({ sql: "PRAGMA user_version" });
    return Number(rows[0]?.[0] ?? 0);
  }
}
