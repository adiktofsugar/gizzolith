import { CacheDatabase, ContentFiles, ContentReader, HttpFetcher, LibraryDatabase, LibrarySnapshots } from "@feed-reader/core";
import { type Container, defineProviders } from "@needle-di/core";
import { BrowserContentReader } from "../content/BrowserContentReader.ts";
import { DevServerClient } from "./DevServerClient.ts";
import { DevServerContentFiles } from "./DevServerContentFiles.ts";
import { DevServerDatabase } from "./DevServerDatabase.ts";
import { DevServerHttpFetcher } from "./DevServerHttpFetcher.ts";
import { DevServerSnapshots } from "./DevServerSnapshots.ts";

function connectDatabase(name: "library" | "cache") {
  return (container: Container) => {
    const { api } = container.get(DevServerClient);
    return new DevServerDatabase(api[name]);
  };
}

/** What core leaves to its host: where data is stored, how to reach the network, and how to read what it finds. */
export const browserProviders = defineProviders(
  { provide: LibraryDatabase, useFactory: connectDatabase("library") },
  { provide: CacheDatabase, useFactory: connectDatabase("cache") },
  { provide: ContentFiles, useClass: DevServerContentFiles },
  { provide: ContentReader, useClass: BrowserContentReader },
  { provide: HttpFetcher, useClass: DevServerHttpFetcher },
  { provide: LibrarySnapshots, useClass: DevServerSnapshots },
);
