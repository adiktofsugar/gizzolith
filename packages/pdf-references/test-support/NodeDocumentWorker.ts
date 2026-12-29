import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { DocumentWorkerClient, type MessageWorker } from "../src/DocumentWorkerClient.ts";

const BUILD_FOLDER = new URL("../vendor/document-worker/build/", import.meta.url);

/** Runs the browser's worker in Node. */
export function createNodeDocumentWorker(): DocumentWorkerClient {
  const entry = new URL("./node-worker-entry.ts", import.meta.url);
  const thread = new Worker(entry, { workerData: fileURLToPath(new URL("worker.js", BUILD_FOLDER)) });
  const worker: MessageWorker = {
    postMessage: (message, transfer) => thread.postMessage(message, transfer),
    addEventListener(type: string, listener: (event: never) => void) {
      if (type === "message") thread.on("message", (data) => listener({ data } as never));
      else thread.on("error", (error) => listener(error as never));
    },
    terminate: () => void thread.terminate(),
  };
  return new DocumentWorkerClient(worker, (path) => readFile(new URL(path, BUILD_FOLDER)));
}
