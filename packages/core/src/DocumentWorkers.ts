import type { DocumentWorkerClient } from "@feed-reader/pdf-references";

/** Starts the workers that find what PDFs refer to. Supplied by the app that hosts core. */
export abstract class DocumentWorkers {
  /** Each worker reads one PDF. */
  abstract start(): Promise<DocumentWorkerClient>;
}
