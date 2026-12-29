import { mkdirSync } from "node:fs";
import { join } from "node:path";
import envPaths from "env-paths";
import type { Plugin, ViteDevServer } from "vite";
import { ContentFolder } from "./ContentFolder.ts";
import { DevBackend } from "./DevBackend.ts";
import { SnapshotFolder } from "./SnapshotFolder.ts";
import { SqliteFile } from "./SqliteFile.ts";

export class DevBackendPlugin implements Plugin {
  readonly name = "feed-reader-dev-backend";
  readonly apply = "serve";

  configureServer(server: ViteDevServer): void {
    const defaultFolder = envPaths("feed-reader", { suffix: "" }).data;
    const dataFolder = process.env.FEED_READER_DATA_DIR ?? defaultFolder;
    mkdirSync(dataFolder, { recursive: true });
    server.config.logger.info(`  Data folder: ${dataFolder}`);

    const library = new SqliteFile(join(dataFolder, "library.db"));
    const cache = new SqliteFile(join(dataFolder, "cache.db"));
    const snapshots = new SnapshotFolder(join(dataFolder, "snapshots"), library);
    const content = new ContentFolder(join(dataFolder, "content"));
    const backend = new DevBackend(library, cache, content, snapshots);
    server.middlewares.use(backend.middleware);
    server.httpServer?.once("close", () => backend.close());
  }
}
