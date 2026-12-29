/// <reference path="./vendor-modules.d.ts" />
import { inflateSync } from "fflate";
import { md5 } from "hash-wasm";
import type { StructuredDocumentText } from "../vendor/document-worker/structured-document-text/schema.d.ts";
import { openStructuredDocumentTextPack } from "../vendor/document-worker/structured-document-text/src/pack/reader.js";

/** The parts of a web worker this needs. */
export interface MessageWorker {
  postMessage(message: unknown, transfer: ArrayBuffer[]): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "error", listener: (event: { message: string }) => void): void;
  terminate(): void;
}

/** Reads one of the files built beside worker.js, like "onnx/ort-wasm-simd-threaded.wasm". */
export type AssetReader = (path: string) => Promise<Uint8Array>;

interface WorkerMessage {
  id?: number;
  action?: string;
  data?: unknown;
  responseID?: number;
  error?: { message?: string };
}

const REQUEST_ID = 1;

/** Runs Zotero's document-worker on one PDF. The worker is used up, which also frees the memory its models take. */
export class DocumentWorkerClient {
  readonly #worker: MessageWorker;
  readonly #readAsset: AssetReader;
  #stop: (reason: Error) => void = () => {};

  constructor(worker: MessageWorker, readAsset: AssetReader) {
    this.#worker = worker;
    this.#readAsset = readAsset;
  }

  async readStructuredText(pdf: Uint8Array): Promise<StructuredDocumentText> {
    try {
      const pack = await this.#request(pdf, await md5(pdf));
      const opened = await openStructuredDocumentTextPack(pack, { inflate: (bytes) => inflateSync(bytes) });
      return (await opened.materialize()) as StructuredDocumentText;
    } finally {
      this.#worker.terminate();
    }
  }

  cancel(): void {
    this.#worker.terminate();
    this.#stop(new Error("Canceled"));
  }

  #request(pdf: Uint8Array, sourceHash: string): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      this.#stop = reject;
      this.#worker.addEventListener("error", (event) => reject(new Error(event.message)));
      this.#worker.addEventListener("message", (event) => {
        const message = event.data as WorkerMessage;
        if (message.action === "FetchData") void this.#sendAsset(message);
        if (message.responseID !== REQUEST_ID) return;
        if (message.error) reject(new Error(message.error.message ?? "The document worker failed"));
        else resolve((message.data as { buf: ArrayBuffer }).buf);
      });
      // Transferring takes the bytes away from the caller, who still needs them.
      const buf = new Uint8Array(pdf).buffer;
      const data = { buf, contentType: "application/pdf", password: "", sourceHash };
      this.#worker.postMessage({ id: REQUEST_ID, action: "getStructuredDocumentText", data }, [buf]);
    });
  }

  async #sendAsset({ id, data }: WorkerMessage): Promise<void> {
    try {
      const asset = await this.#readAsset(String(data));
      this.#worker.postMessage({ responseID: id, data: asset }, []);
    } catch (error) {
      this.#worker.postMessage({ responseID: id, error: String(error) }, []);
    }
  }
}
