import type { Database, SqlStatement, SqlValue } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { DevServerClient } from "./dev-server-client.ts";

abstract class DevServerDatabase implements Database {
  protected abstract readonly path: string;

  constructor(private readonly client: DevServerClient) {}

  async query<Row>(sql: string, params: SqlValue[] = []): Promise<Row[]> {
    const response = await this.client.post(`${this.path}/query`, { sql, params });
    return (await response.json()) as Row[];
  }

  async writeBatch(statements: SqlStatement[]): Promise<void> {
    await this.client.post(`${this.path}/batch`, { statements });
  }
}

@injectable()
export class DevServerLibraryDatabase extends DevServerDatabase {
  protected readonly path = "/api/library";

  constructor(client = inject(DevServerClient)) {
    super(client);
  }
}

@injectable()
export class DevServerCacheDatabase extends DevServerDatabase {
  protected readonly path = "/api/cache";

  constructor(client = inject(DevServerClient)) {
    super(client);
  }
}
