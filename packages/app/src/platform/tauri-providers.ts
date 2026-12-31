import {
  CacheDatabase,
  ContentFiles,
  ContentReader,
  HostPlatform,
  HttpFetcher,
  LibraryDatabase,
  LibrarySnapshots,
  SharedText,
} from "@feed-reader/core";
import { type Container, defineProviders } from "@needle-di/core";
import { BrowserContentReader } from "../content/BrowserContentReader.ts";
import { TauriCommands } from "./TauriCommands.ts";
import { TauriContentFiles } from "./TauriContentFiles.ts";
import { type DatabaseName, TauriDatabase } from "./TauriDatabase.ts";
import { TauriHttpFetcher } from "./TauriHttpFetcher.ts";
import { TauriPlatform } from "./TauriPlatform.ts";
import { TauriSharedText } from "./TauriSharedText.ts";
import { TauriSnapshots } from "./TauriSnapshots.ts";

function connectDatabase(name: DatabaseName) {
  return (container: Container) => new TauriDatabase(container.get(TauriCommands), name);
}

/**
 * What core leaves to its host: where data is stored, how to reach the network and other apps, and how
 * to read what it finds.
 */
export const tauriProviders = defineProviders(
  { provide: LibraryDatabase, useFactory: connectDatabase("library") },
  { provide: CacheDatabase, useFactory: connectDatabase("cache") },
  { provide: ContentFiles, useClass: TauriContentFiles },
  { provide: ContentReader, useClass: BrowserContentReader },
  { provide: HostPlatform, useClass: TauriPlatform },
  { provide: HttpFetcher, useClass: TauriHttpFetcher },
  { provide: LibrarySnapshots, useClass: TauriSnapshots },
  { provide: SharedText, useClass: TauriSharedText },
);
