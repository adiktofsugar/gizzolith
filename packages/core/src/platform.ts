import { InjectionToken } from "@needle-di/core";

export type SqlValue = string | number | null;

export interface SqlStatement {
  sql: string;
  params?: SqlValue[];
}

export interface Database {
  query<Row>(sql: string, params?: SqlValue[]): Promise<Row[]>;
  /** Runs every statement in one transaction: all of them apply, or none do. */
  writeBatch(statements: SqlStatement[]): Promise<void>;
}

export interface HttpResponse {
  status: number;
  /** Header names are lowercase. */
  headers: Record<string, string>;
  body: Uint8Array;
  /** The URL after redirects. */
  finalUrl: string;
}

export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;

export interface FetchOptions {
  headers?: Record<string, string>;
  /** Covers the whole download. Defaults to `DEFAULT_FETCH_TIMEOUT_MS`. */
  timeoutMs?: number;
}

export interface HttpFetcher {
  get(url: string, options?: FetchOptions): Promise<HttpResponse>;
}

export interface ExternalOpener {
  open(url: string): void;
}

export interface LibrarySnapshots {
  /** Takes at most one snapshot per day. */
  takeDaily(): Promise<void>;
  takeBeforeMigration(fromVersion: number): Promise<void>;
}

export interface Clock {
  now(): number;
}

/** Data that can't be recreated: feeds, posts, history. */
export const LIBRARY_DATABASE = new InjectionToken<Database>("LibraryDatabase");
/** Data that can be downloaded again. Safe to delete at any time. */
export const CACHE_DATABASE = new InjectionToken<Database>("CacheDatabase");
export const HTTP_FETCHER = new InjectionToken<HttpFetcher>("HttpFetcher");
export const EXTERNAL_OPENER = new InjectionToken<ExternalOpener>("ExternalOpener");
export const LIBRARY_SNAPSHOTS = new InjectionToken<LibrarySnapshots>("LibrarySnapshots");
export const CLOCK = new InjectionToken<Clock>("Clock", {
  factory: () => ({ now: () => Date.now() }),
});
