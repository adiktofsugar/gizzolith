import { Database, type SqlRow, type SqlStatement } from "@feed-reader/core";
import type { TauriCommands } from "./TauriCommands.ts";

export type DatabaseName = "library" | "cache";

export class TauriDatabase extends Database {
  constructor(
    private readonly commands: TauriCommands,
    private readonly name: DatabaseName,
  ) {
    super();
  }

  query(statement: SqlStatement): Promise<SqlRow[]> {
    return this.commands.run("query_database", { database: this.name, statement });
  }

  batch(statements: SqlStatement[]): Promise<SqlRow[][]> {
    return this.commands.run("batch_database", { database: this.name, statements });
  }
}
