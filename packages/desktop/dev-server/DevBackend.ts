import type { IncomingMessage, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import type { ContentFolder } from "./ContentFolder.ts";
import { createDevApi } from "./dev-api.ts";
import { SiteRelay } from "./SiteRelay.ts";
import type { SnapshotFolder } from "./SnapshotFolder.ts";
import type { SqliteFile } from "./SqliteFile.ts";

/** Gives the browser what the packaged app gets natively: SQLite files, and fetching without CORS. */
export class DevBackend {
  private readonly answer: ReturnType<typeof getRequestListener>;

  constructor(
    private readonly library: SqliteFile,
    private readonly cache: SqliteFile,
    content: ContentFolder,
    snapshots: SnapshotFolder,
  ) {
    const api = createDevApi({ library, cache, content, snapshots, relay: new SiteRelay() });
    // Vite shares this process, so its Request and Response must stay Node's own.
    this.answer = getRequestListener(api.fetch, { overrideGlobalObjects: false });
  }

  readonly middleware = (request: IncomingMessage, response: ServerResponse, next: () => void): void => {
    if (request.url?.startsWith("/api/")) void this.answer(request, response);
    else next();
  };

  close(): void {
    this.library.close();
    this.cache.close();
  }
}
