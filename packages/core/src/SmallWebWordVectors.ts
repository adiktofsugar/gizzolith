import { Tokenizer } from "@huggingface/tokenizers";
import { inject, injectable } from "@needle-di/core";
import { SMALL_WEB_TOKENIZER_JSON, SMALL_WEB_WORD_VECTOR_BYTES } from "./small-web-data.ts";

/** How many numbers a vector has. */
export const VECTOR_SIZE = 256;
/** Vectors are saved with a byte per number. */
export const BYTE_SCALE = 127;
// The start of a long text already says what it's about.
const MAX_TOKENS = 256;
const UNKNOWN_TOKEN = "[UNK]";

export function normalizeVector(vector: Float32Array): Float32Array {
  const length = Math.hypot(...vector);
  return length === 0 ? vector : vector.map((value) => value / length);
}

/** Turns text into vectors that are close together when the meanings are. See `docs/small-web.md`. */
@injectable()
export class SmallWebWordVectors {
  private readonly tokenizer: Tokenizer;
  private readonly unknownId: number | undefined;

  constructor(
    private readonly vectors = inject(SMALL_WEB_WORD_VECTOR_BYTES),
    tokenizerJson = inject(SMALL_WEB_TOKENIZER_JSON),
  ) {
    this.tokenizer = new Tokenizer(JSON.parse(tokenizerJson), {});
    this.unknownId = this.tokenizer.token_to_id(UNKNOWN_TOKEN);
  }

  /** The direction that the text's words have on average, with a length of 1. All zeros if it has no known words. */
  vectorize(text: string): Float32Array {
    const { ids } = this.tokenizer.encode(text, { add_special_tokens: false });
    const knownIds = ids.slice(0, MAX_TOKENS).filter((id) => id !== this.unknownId);
    const sum = new Float32Array(VECTOR_SIZE);
    for (const id of knownIds) {
      const start = id * VECTOR_SIZE;
      for (let i = 0; i < VECTOR_SIZE; i++) sum[i]! += this.vectors[start + i]!;
    }
    return normalizeVector(sum);
  }
}
