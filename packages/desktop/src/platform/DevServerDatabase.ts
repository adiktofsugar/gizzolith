import { Database, type SqlRow, type SqlStatement } from "@feed-reader/core";
import type { DevServerClient } from "./DevServerClient.ts";

/** The library and the cache have the same endpoints at different addresses. */
type DatabaseEndpoints = DevServerClient["api"]["library" | "cache"];

export class DevServerDatabase extends Database {
  constructor(private readonly endpoints: DatabaseEndpoints) {
    super();
  }

  async query(statement: SqlStatement): Promise<SqlRow[]> {
    const response = await this.endpoints.query.$post({ json: statement });
    return response.json();
  }

  async batch(statements: SqlStatement[]): Promise<SqlRow[][]> {
    const response = await this.endpoints.batch.$post({ json: { statements } });
    return response.json();
  }
}
