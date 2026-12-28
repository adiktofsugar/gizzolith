import { DatabaseSync } from "node:sqlite";
import type { SqlRow, SqlStatement } from "@feed-reader/core";

export class SqliteFile {
  private readonly sqlite: DatabaseSync;

  constructor(path: string) {
    this.sqlite = new DatabaseSync(path);
    this.sqlite.exec("PRAGMA journal_mode = WAL");
    this.sqlite.exec("PRAGMA foreign_keys = ON");
    this.sqlite.exec("PRAGMA busy_timeout = 5000");
  }

  query({ sql, params = [] }: SqlStatement): SqlRow[] {
    const statement = this.sqlite.prepare(sql);
    statement.setReturnArrays(true);
    return statement.all(...params) as unknown as SqlRow[];
  }

  batch(statements: SqlStatement[]): SqlRow[][] {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      const results = statements.map((statement) => this.query(statement));
      this.sqlite.exec("COMMIT");
      return results;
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
