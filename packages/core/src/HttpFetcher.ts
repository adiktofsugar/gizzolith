import type { HttpResponse } from "./HttpResponse.ts";

export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;

export interface FetchOptions {
  headers?: Record<string, string>;
  /** Covers the whole download. Defaults to `DEFAULT_FETCH_TIMEOUT_MS`. */
  timeoutMs?: number;
}

/** Supplied by the app that hosts core, since browsers can't fetch most sites directly. */
export abstract class HttpFetcher {
  abstract get(url: string, options?: FetchOptions): Promise<HttpResponse>;
}
