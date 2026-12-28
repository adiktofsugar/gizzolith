import { DatabaseSync } from "node:sqlite";
import type { Database, SqlStatement, SqlValue } from "../src/platform.ts";

export class InMemoryDatabase implements Database {
  private readonly sqlite = new DatabaseSync(":memory:");

  async query<Row>(sql: string, params: SqlValue[] = []): Promise<Row[]> {
    return this.sqlite.prepare(sql).all(...params) as Row[];
  }

  async writeBatch(statements: SqlStatement[]): Promise<void> {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      for (const { sql, params = [] } of statements) this.sqlite.prepare(sql).run(...params);
      this.sqlite.exec("COMMIT");
    } catch (error) {
      this.sqlite.exec("ROLLBACK");
      throw error;
    }
  }
}
