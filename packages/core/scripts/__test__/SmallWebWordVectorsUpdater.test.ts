import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VECTOR_SIZE } from "../../src/SmallWebWordVectors.ts";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { SmallWebFiles } from "../SmallWebFiles.ts";
import { MODEL_URL, TOKENIZER_URL, SmallWebWordVectorsUpdater } from "../SmallWebWordVectorsUpdater.ts";

const TOKENIZER = '{"model":{}}';

interface ModelOptions {
  dtype?: string;
  size?: number;
  headerPadding?: number;
}

/** A safetensors file with a vector for each of the values, filled with it. */
function modelFile(values: number[], options: ModelOptions = {}): Uint8Array {
  const { dtype = "F32", size = VECTOR_SIZE, headerPadding = 0 } = options;
  const numbers = new Float32Array(values.flatMap((value) => Array<number>(size).fill(value)));
  const embeddings = { dtype, shape: [values.length, size], data_offsets: [0, numbers.byteLength] };
  const header = Buffer.from(JSON.stringify({ embeddings }) + " ".repeat(headerPadding));
  const headerLength = Buffer.alloc(8);
  headerLength.writeBigUInt64LE(BigInt(header.length));
  return Buffer.concat([headerLength, header, Buffer.from(numbers.buffer)]);
}

describe("SmallWebWordVectorsUpdater", () => {
  let directory: string;
  let http: FakeHttp;
  let updater: SmallWebWordVectorsUpdater;

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "word-vectors-updater-"));
    http = new FakeHttp();
    http.pages.set(TOKENIZER_URL, { body: TOKENIZER });
    updater = new SmallWebWordVectorsUpdater(http, new SmallWebFiles(directory));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(directory, { recursive: true });
  });

  // The numbers only start at a multiple of 4 for one of these.
  it.each([0, 1, 2, 3])("saves a byte per number, with a header padded by %i", async (headerPadding) => {
    http.pages.set(MODEL_URL, { body: modelFile([0.5, -2, 1], { headerPadding }) });
    await updater.update();
    const saved = new Int8Array(fs.readFileSync(path.join(directory, "small-web-word-vectors.bin")));
    const expected = [32, -127, 64].flatMap((value) => Array<number>(VECTOR_SIZE).fill(value));
    expect([...saved]).toEqual(expected);
    const tokenizer = fs.readFileSync(path.join(directory, "small-web-word-vectors-tokenizer.json"), "utf8");
    expect(tokenizer).toBe(TOKENIZER);
  });

  it("refuses vectors of another type or size", async () => {
    http.pages.set(MODEL_URL, { body: modelFile([1], { dtype: "F16" }) });
    await expect(updater.update()).rejects.toThrow("Unexpected vectors: F16");
    http.pages.set(MODEL_URL, { body: modelFile([1], { size: 64 }) });
    await expect(updater.update()).rejects.toThrow("Unexpected vectors: F32, 1,64");
    expect(fs.readdirSync(directory)).toEqual([]);
  });

  it("saves nothing if a download fails", async () => {
    http.pages.set(MODEL_URL, { body: modelFile([1]) });
    http.pages.delete(TOKENIZER_URL);
    await expect(updater.update()).rejects.toThrow("HTTP 404");
    expect(fs.readdirSync(directory)).toEqual([]);
  });
});
