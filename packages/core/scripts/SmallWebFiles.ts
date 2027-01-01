import fs from "node:fs";
import path from "node:path";
import { inject, injectable, InjectionToken } from "@needle-di/core";
import { formatSmallWebList, parseSmallWebList, type SmallWebFeed } from "../src/small-web-list.ts";
import { VECTOR_SIZE, SmallWebWordVectors } from "../src/SmallWebWordVectors.ts";

export const SMALL_WEB_DIRECTORY = new InjectionToken<string>("SMALL_WEB_DIRECTORY");

export interface IndexedFeed extends SmallWebFeed {
  /** What the feed is about, as `vectorizeFeed` made it. */
  vector: Int8Array;
}

/**
 * The Small Web files that come with the app: the list of feeds, their vectors in the same order, and the model that
 * made those.
 */
@injectable()
export class SmallWebFiles {
  private readonly listFile: string;
  private readonly vectorsFile: string;
  private readonly wordVectorsFile: string;
  private readonly tokenizerFile: string;

  constructor(directory = inject(SMALL_WEB_DIRECTORY)) {
    this.listFile = path.join(directory, "small-web-feeds.tsv");
    this.vectorsFile = path.join(directory, "small-web-vectors.bin");
    this.wordVectorsFile = path.join(directory, "small-web-word-vectors.bin");
    this.tokenizerFile = path.join(directory, "small-web-word-vectors-tokenizer.json");
  }

  readFeeds(): IndexedFeed[] {
    if (!fs.existsSync(this.listFile)) return [];
    const feeds = parseSmallWebList(fs.readFileSync(this.listFile, "utf8"));
    const vectors = new Int8Array(fs.readFileSync(this.vectorsFile));
    // Each feed's vector is only known by its position.
    if (vectors.length !== feeds.length * VECTOR_SIZE) {
      throw new Error(`There are ${feeds.length} saved feeds, but ${vectors.length / VECTOR_SIZE} vectors`);
    }
    return feeds.map((feed, position) => {
      const start = position * VECTOR_SIZE;
      return { ...feed, vector: vectors.subarray(start, start + VECTOR_SIZE) };
    });
  }

  saveFeeds(feeds: Iterable<IndexedFeed>): void {
    const sortedFeeds = [...feeds].sort((a, b) => (a.url < b.url ? -1 : 1));
    const vectors = new Int8Array(sortedFeeds.length * VECTOR_SIZE);
    for (const [position, feed] of sortedFeeds.entries()) vectors.set(feed.vector, position * VECTOR_SIZE);
    fs.writeFileSync(this.listFile, formatSmallWebList(sortedFeeds));
    fs.writeFileSync(this.vectorsFile, vectors);
  }

  readWordVectors(): SmallWebWordVectors {
    const vectors = new Int8Array(fs.readFileSync(this.wordVectorsFile));
    return new SmallWebWordVectors(vectors, fs.readFileSync(this.tokenizerFile, "utf8"));
  }

  saveWordVectors(vectors: Int8Array, tokenizer: Uint8Array): void {
    fs.writeFileSync(this.wordVectorsFile, vectors);
    fs.writeFileSync(this.tokenizerFile, tokenizer);
  }
}
