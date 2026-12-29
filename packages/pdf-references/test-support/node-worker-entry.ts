import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { parentPort, workerData } from "node:worker_threads";

const port = parentPort!;
const scope = globalThis as unknown as Record<string, unknown> & { onmessage(event: { data: unknown }): void };

// pdf.js creates these while loading, though reading text never uses them.
scope.DOMMatrix = scope.Path2D = scope.ImageData = class {};
scope.self = globalThis;
scope.postMessage = (message: unknown) => port.postMessage(message);

// Seeing Node's `process` makes pdf.js look for parts that a web worker's bundle leaves out.
const source = readFileSync(workerData as string, "utf8");
runInThisContext(`(function (process) {${source}\n})`)(undefined);
port.on("message", (data) => scope.onmessage({ data }));
