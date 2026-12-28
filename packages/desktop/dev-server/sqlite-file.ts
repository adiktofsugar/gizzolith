import { DatabaseSync } from "node:sqlite";
import type { SqlStatement, SqlValue } from "@feed-reader/core";

export class SqliteFile {
  private readonly sqlite: DatabaseSync;

  constructor(path: string) {
    this.sqlite = new DatabaseSync(path);
    this.sqlite.exec("PRAGMA journal_mode = WAL");
    this.sqlite.exec("PRAGMA foreign_keys = ON");
    this.sqlite.exec("PRAGMA busy_timeout = 5000");
  }

  query(sql: string, params: SqlValue[] = []): unknown[] {
    return this.sqlite.prepare(sql).all(...params);
  }

  writeBatch(statements: SqlStatement[]): void {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      for (const { sql, params = [] } of statements) this.sqlite.prepare(sql).run(...params);
      this.sqlite.exec("COMMIT");
    } catch (error) {
      this.sqlite.exec("ROLLBACK");
      throw error;
    }
  }

  copyTo(path: string): void {
    this.sqlite.prepare("VACUUM INTO ?").run(path);
  }

  close(): void {
    this.sqlite.close();
  }
}
