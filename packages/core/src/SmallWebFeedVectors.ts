import { inject, injectable } from "@needle-di/core";
import { SMALL_WEB_FEED_VECTOR_BYTES } from "./small-web-data.ts";
import { BYTE_SCALE, SmallWebWordVectors, VECTOR_SIZE } from "./SmallWebWordVectors.ts";

// Everything is a little similar to everything else. Below this, feeds mostly have nothing to do with the text.
const MIN_SIMILARITY = 0.3;

/** Finds the feeds whose meaning is closest to a text, even if they have none of its words. */
@injectable()
export class SmallWebFeedVectors {
  /** The feeds' vectors are one after another, as `vectorizeFeed` made them. */
  constructor(
    private readonly words = inject(SmallWebWordVectors),
    private readonly vectors = inject(SMALL_WEB_FEED_VECTOR_BYTES),
  ) {}

  get count(): number {
    return this.vectors.length / VECTOR_SIZE;
  }

  /** The positions of the similar feeds, best first. */
  findSimilar(text: string): number[] {
    const target = this.words.vectorize(text);
    const matches: { position: number; similarity: number }[] = [];
    for (let position = 0; position < this.count; position++) {
      const similarity = this.compare(target, position);
      if (similarity >= MIN_SIMILARITY) matches.push({ position, similarity });
    }
    matches.sort((a, b) => b.similarity - a.similarity);
    return matches.map((match) => match.position);
  }

  /** From -1 to 1. */
  private compare(target: Float32Array, position: number): number {
    const start = position * VECTOR_SIZE;
    let sum = 0;
    for (let i = 0; i < VECTOR_SIZE; i++) sum += target[i]! * this.vectors[start + i]!;
    return sum / BYTE_SCALE;
  }
}
