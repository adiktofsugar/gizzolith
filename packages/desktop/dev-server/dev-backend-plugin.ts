import { mkdirSync } from "node:fs";
import { join } from "node:path";
import envPaths from "env-paths";
import type { Plugin } from "vite";
import { DevBackend } from "./dev-backend.ts";
import { SnapshotFolder } from "./snapshot-folder.ts";
import { SqliteFile } from "./sqlite-file.ts";

export function devBackendPlugin(): Plugin {
  return {
    name: "feed-reader-dev-backend",
    apply: "serve",
    configureServer(server) {
      const defaultFolder = envPaths("feed-reader", { suffix: "" }).data;
      const dataFolder = process.env.FEED_READER_DATA_DIR ?? defaultFolder;
      mkdirSync(dataFolder, { recursive: true });
      server.config.logger.info(`  Data folder: ${dataFolder}`);

      const library = new SqliteFile(join(dataFolder, "library.db"));
      const cache = new SqliteFile(join(dataFolder, "cache.db"));
      const snapshots = new SnapshotFolder(join(dataFolder, "snapshots"), library);
      const backend = new DevBackend(library, cache, snapshots);
      server.middlewares.use(backend.middleware);
      server.httpServer?.once("close", () => backend.close());
    },
  };
}
