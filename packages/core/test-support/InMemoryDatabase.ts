import { DatabaseSync } from "node:sqlite";
import { Database, type SqlRow, type SqlStatement } from "../src/Database.ts";

export class InMemoryDatabase extends Database {
  private readonly sqlite = new DatabaseSync(":memory:");

  async query({ sql, params = [] }: SqlStatement): Promise<SqlRow[]> {
    const statement = this.sqlite.prepare(sql);
    statement.setReturnArrays(true);
    return statement.all(...params) as unknown as SqlRow[];
  }

  async batch(statements: SqlStatement[]): Promise<SqlRow[][]> {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      const results: SqlRow[][] = [];
      for (const statement of statements) results.push(await this.query(statement));
      this.sqlite.exec("COMMIT");
      return results;
    } catch (error) {
      this.sqlite.exec("ROLLBACK");
      throw error;
    }
  }
}
