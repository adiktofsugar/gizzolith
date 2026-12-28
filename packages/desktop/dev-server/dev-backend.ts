import type { IncomingMessage, ServerResponse } from "node:http";
import { json } from "node:stream/consumers";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { SqlStatement, SqlValue } from "@feed-reader/core";
import { Agent, fetch } from "undici";
import type { SnapshotFolder } from "./snapshot-folder.ts";
import type { SqliteFile } from "./sqlite-file.ts";

const TIMEOUT_CODES = new Set(["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"]);
/** The part of a fetch's timeout spent on one of a site's addresses before trying the next. */
const SHARE_PER_ADDRESS = 0.1;
const USER_AGENT = "Mozilla/5.0 (compatible; feed-reader)";

type Handler = (body: never, response: ServerResponse) => unknown;

interface QueryBody {
  sql: string;
  params?: SqlValue[];
}

interface BatchBody {
  statements: SqlStatement[];
}

interface FetchBody {
  url: string;
  headers: Record<string, string>;
  timeoutMs: number;
}

/** Gives the browser what the packaged app gets natively: SQLite files, and fetching without CORS. */
export class DevBackend {
  private readonly handlers: Map<string, Handler>;

  constructor(
    private readonly library: SqliteFile,
    private readonly cache: SqliteFile,
    private readonly snapshots: SnapshotFolder,
  ) {
    this.handlers = new Map<string, Handler>([
      ["/api/library/query", ({ sql, params }: QueryBody) => library.query(sql, params)],
      ["/api/library/batch", ({ statements }: BatchBody) => library.writeBatch(statements)],
      ["/api/cache/query", ({ sql, params }: QueryBody) => cache.query(sql, params)],
      ["/api/cache/batch", ({ statements }: BatchBody) => cache.writeBatch(statements)],
      ["/api/snapshots/daily", () => this.snapshots.takeDaily(new Date())],
      [
        "/api/snapshots/before-migration",
        ({ fromVersion }: { fromVersion: number }) => this.snapshots.takeBeforeMigration(fromVersion, new Date()),
      ],
      ["/api/fetch", (body: FetchBody, response) => this.relayFetch(body, response)],
    ]);
  }

  readonly middleware = (request: IncomingMessage, response: ServerResponse, next: () => void): void => {
    const handler = request.method === "POST" ? this.handlers.get(request.url ?? "") : undefined;
    if (handler) void this.handle(request, response, handler);
    else next();
  };

  close(): void {
    this.library.close();
    this.cache.close();
  }

  private async handle(request: IncomingMessage, response: ServerResponse, handler: Handler): Promise<void> {
    try {
      const body = (await json(request)) as never;
      const result = await handler(body, response);
      if (!response.headersSent) this.sendJson(response, 200, result);
    } catch (error) {
      if (response.headersSent) response.destroy();
      else this.sendJson(response, 500, { error: this.describeFailure(error) });
    }
  }

  private async relayFetch(request: FetchBody, response: ServerResponse): Promise<void> {
    const { timeoutMs } = request;
    // Node gives each address 250 ms by default, which distant sites can't always meet.
    const timeoutPerAddress = Math.ceil(timeoutMs * SHARE_PER_ADDRESS);
    const agent = new Agent({
      autoSelectFamily: true,
      autoSelectFamilyAttemptTimeout: timeoutPerAddress,
      connect: { timeout: timeoutMs },
      headersTimeout: timeoutMs,
      bodyTimeout: timeoutMs,
    });
    try {
      await this.relayThrough(agent, request, response);
    } finally {
      await agent.destroy();
    }
  }

  private async relayThrough(agent: Agent, request: FetchBody, response: ServerResponse): Promise<void> {
    const { url, headers, timeoutMs } = request;
    const upstream = await fetch(url, {
      dispatcher: agent,
      headers: { "user-agent": USER_AGENT, ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const details = {
      status: upstream.status,
      headers: Object.fromEntries(upstream.headers),
      finalUrl: upstream.url,
    };
    // The site's own status and headers travel separately so the browser doesn't act on them.
    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "x-upstream-response": encodeURIComponent(JSON.stringify(details)),
    });
    if (!upstream.body) {
      response.end();
      return;
    }
    await pipeline(Readable.fromWeb(upstream.body as never), response);
  }

  private sendJson(response: ServerResponse, status: number, value: unknown): void {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(value ?? null));
  }

  private describeFailure(error: unknown): string {
    if (!(error instanceof Error)) return String(error);
    // Node's fetch reports every network failure as "fetch failed" and puts the reason in the cause.
    const cause = error.cause instanceof Error ? error.cause : error;
    // A site with several addresses fails with one error for each, and no message overall.
    const reasons: NodeJS.ErrnoException[] = cause instanceof AggregateError ? cause.errors : [cause];
    const isTimeout = reasons.some(({ name, code }) => name === "TimeoutError" || TIMEOUT_CODES.has(code ?? ""));
    if (isTimeout) return "The site took too long to answer";
    return reasons[0]?.message || error.message;
  }
}
