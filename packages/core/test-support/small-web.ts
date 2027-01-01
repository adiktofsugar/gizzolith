import fs from "node:fs";
import path from "node:path";
import { vectorizeFeed } from "../src/small-web-feed-vector.ts";
import type { SmallWebFeed } from "../src/small-web-list.ts";
import { buildSmallWebMinisearch } from "../src/small-web-minisearch.ts";
import { SmallWebFeedVectors } from "../src/SmallWebFeedVectors.ts";
import { SmallWebIndex } from "../src/SmallWebIndex.ts";
import { VECTOR_SIZE, SmallWebWordVectors } from "../src/SmallWebWordVectors.ts";

export interface ListedFeed extends Partial<SmallWebFeed> {
  url: string;
  postTitles?: string[];
}

const SOURCE_DIRECTORY = path.join(import.meta.dirname, "../src");

/** The real ones, because made-up ones couldn't show that it finds what people mean. */
export function readWordVectors(): SmallWebWordVectors {
  const vectors = fs.readFileSync(path.join(SOURCE_DIRECTORY, "small-web-word-vectors.bin"));
  const tokenizer = fs.readFileSync(path.join(SOURCE_DIRECTORY, "small-web-word-vectors-tokenizer.json"), "utf8");
  return new SmallWebWordVectors(new Int8Array(vectors), tokenizer);
}

export async function buildSmallWeb(words: SmallWebWordVectors, listedFeeds: ListedFeed[]): Promise<SmallWebIndex> {
  const feeds = listedFeeds.map(({ url, title = null, description = null, siteUrl = null }) => {
    return { url, title, description, siteUrl };
  });
  const vectors = new Int8Array(feeds.length * VECTOR_SIZE);
  for (const [position, feed] of feeds.entries()) {
    const postTitles = listedFeeds[position]?.postTitles ?? [];
    vectors.set(vectorizeFeed(words, feed, postTitles), position * VECTOR_SIZE);
  }
  const minisearch = await buildSmallWebMinisearch(feeds);
  return new SmallWebIndex(feeds, new SmallWebFeedVectors(words, vectors), minisearch);
}
