import type { DocumentWorkers } from "@feed-reader/core";
import type { DocumentWorkerClient } from "@feed-reader/pdf-references";
import { injectable } from "@needle-di/core";

@injectable()
export class BrowserDocumentWorkers implements DocumentWorkers {
  async start(): Promise<DocumentWorkerClient> {
    // The worker's script is 5 MB, and only PDFs need it.
    const { createBrowserDocumentWorker } = await import("./browser-document-worker.ts");
    return createBrowserDocumentWorker();
  }
}
