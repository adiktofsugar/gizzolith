import { DocumentWorkerClient } from "@feed-reader/pdf-references";

const BUILD_FOLDER = "../../../pdf-references/vendor/document-worker/build/";
// Inlining would put hundreds of small font files in the script.
const assetUrls = import.meta.glob<string>("../../../pdf-references/vendor/document-worker/build/*/**", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
});

function urlOf(path: string): string {
  const url = assetUrls[BUILD_FOLDER + path];
  if (!url) throw new Error(`The document worker has no file ${path}`);
  return url;
}

async function readAsset(path: string): Promise<Uint8Array> {
  const response = await fetch(urlOf(path));
  if (!response.ok) throw new Error(`Could not load ${path}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Starting it from text keeps Vite from rewriting the script, which breaks it. */
async function startWorker(): Promise<Worker> {
  const { default: script } = await import("../../../pdf-references/vendor/document-worker/build/worker.js?raw");
  const url = URL.createObjectURL(new Blob([script], { type: "text/javascript" }));
  try {
    return new Worker(url);
  } finally {
    // The worker has already been given the script by then.
    URL.revokeObjectURL(url);
  }
}

export async function createBrowserDocumentWorker(): Promise<DocumentWorkerClient> {
  return new DocumentWorkerClient(await startWorker(), readAsset);
}
