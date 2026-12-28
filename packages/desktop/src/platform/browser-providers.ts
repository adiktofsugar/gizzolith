import {
  CACHE_DATABASE,
  EXTERNAL_OPENER,
  HTTP_FETCHER,
  LIBRARY_DATABASE,
  LIBRARY_SNAPSHOTS,
} from "@feed-reader/core";
import { DevServerCacheDatabase, DevServerLibraryDatabase } from "./dev-server-database.ts";
import { DevServerHttpFetcher } from "./dev-server-http-fetcher.ts";
import { DevServerSnapshots } from "./dev-server-snapshots.ts";
import { NewTabOpener } from "./new-tab-opener.ts";

export const browserProviders = [
  { provide: LIBRARY_DATABASE, useClass: DevServerLibraryDatabase },
  { provide: CACHE_DATABASE, useClass: DevServerCacheDatabase },
  { provide: HTTP_FETCHER, useClass: DevServerHttpFetcher },
  { provide: LIBRARY_SNAPSHOTS, useClass: DevServerSnapshots },
  { provide: EXTERNAL_OPENER, useClass: NewTabOpener },
] as const;
