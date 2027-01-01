import { inject, injectable } from "@needle-di/core";
import { HttpFetcher } from "../src/HttpFetcher.ts";
import { BYTE_SCALE, VECTOR_SIZE } from "../src/SmallWebWordVectors.ts";
import { SmallWebFiles } from "./SmallWebFiles.ts";

// Another revision could have other vectors, which the saved feeds' vectors wouldn't match.
const REVISION = "bf8b056651a2c21b8d2565580b8569da283cab23";
const REPOSITORY_URL = `https://huggingface.co/minishlab/potion-base-8M/resolve/${REVISION}`;
export const MODEL_URL = `${REPOSITORY_URL}/model.safetensors`;
export const TOKENIZER_URL = `${REPOSITORY_URL}/tokenizer.json`;

const DOWNLOAD_TIMEOUT_MS = 300_000;
const HEADER_START = 8;

/** A safetensors file is the length of a JSON header, the header, and then the numbers. */
function readEmbeddings(file: Uint8Array): Float32Array {
  const view = new DataView(file.buffer, file.byteOffset);
  const headerLength = Number(view.getBigUint64(0, true));
  const dataStart = HEADER_START + headerLength;
  const header = JSON.parse(new TextDecoder().decode(file.subarray(HEADER_START, dataStart)));
  const { dtype, shape, data_offsets: offsets } = header.embeddings;
  if (dtype !== "F32" || shape[1] !== VECTOR_SIZE) throw new Error(`Unexpected vectors: ${dtype}, ${shape}`);
  // A copy, because the numbers have to start at a multiple of 4.
  const data = new Uint8Array(file.subarray(dataStart + offsets[0], dataStart + offsets[1]));
  return new Float32Array(data.buffer);
}

/** A quarter of the size, and the search results are nearly the same. */
function toBytes(values: Float32Array): Int8Array {
  const largest = values.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return Int8Array.from(values, (value) => Math.round((value / largest) * BYTE_SCALE));
}

/** Downloads the model that search by meaning uses, and makes it smaller. See `docs/small-web.md`. */
@injectable()
export class SmallWebWordVectorsUpdater {
  constructor(
    private readonly http = inject(HttpFetcher),
    private readonly files = inject(SmallWebFiles),
  ) {}

  async update(): Promise<void> {
    const [model, tokenizer] = await Promise.all([this.download(MODEL_URL), this.download(TOKENIZER_URL)]);
    const vectors = toBytes(readEmbeddings(model));
    this.files.saveWordVectors(vectors, tokenizer);
    console.log(`Saved vectors for ${vectors.length / VECTOR_SIZE} tokens`);
  }

  private async download(url: string): Promise<Uint8Array> {
    const response = await this.http.get(url, { timeoutMs: DOWNLOAD_TIMEOUT_MS });
    response.assertSuccess();
    return response.body;
  }
}
