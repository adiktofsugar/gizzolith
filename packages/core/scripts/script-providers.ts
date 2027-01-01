import path from "node:path";
import { defineProviders } from "@needle-di/core";
import { HttpFetcher } from "../src/HttpFetcher.ts";
import { SmallWebWordVectors } from "../src/SmallWebWordVectors.ts";
import { NodeHttpFetcher } from "./NodeHttpFetcher.ts";
import { SMALL_WEB_DIRECTORY, SmallWebFiles } from "./SmallWebFiles.ts";

const SOURCE_DIRECTORY = path.join(import.meta.dirname, "../src");

/** The real network, and the files that come with the app. Each script also has to provide a `NodeHttpConfig`. */
export const scriptProviders = defineProviders(
  { provide: HttpFetcher, useClass: NodeHttpFetcher },
  { provide: SMALL_WEB_DIRECTORY, useValue: SOURCE_DIRECTORY },
  { provide: SmallWebWordVectors, useFactory: (container) => container.get(SmallWebFiles).readWordVectors() },
);
