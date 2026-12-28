import { drizzle } from "drizzle-orm/sqlite-proxy";

export type SqlValue = string | number | null;

/** One value for each selected column, in order. */
export type SqlRow = SqlValue[];

export interface SqlStatement {
  sql: string;
  params?: SqlValue[];
}

/** Supplied by the app that hosts core, which decides where the SQLite file lives and how to reach it. */
export abstract class Database {
  readonly orm = drizzle(
    async (sql, params, method) => {
      const rows = await this.query({ sql, params });
      // Drizzle expects a lone row here, or undefined when nothing matched, though its types don't say so.
      return { rows: method === "get" ? (rows[0] as SqlRow) : rows };
    },
    async (statements) => {
      const results = await this.batch(statements);
      return results.map((rows) => ({ rows }));
    },
  );

  abstract query(statement: SqlStatement): Promise<SqlRow[]>;

  /** Runs every statement in one transaction: all of them apply, or none do. Returns each one's rows. */
  abstract batch(statements: SqlStatement[]): Promise<SqlRow[][]>;
}

/** Data that can't be recreated: feeds, posts, history. */
export abstract class LibraryDatabase extends Database {}

/** Data that can be downloaded again. Safe to delete at any time. */
export abstract class CacheDatabase extends Database {}
