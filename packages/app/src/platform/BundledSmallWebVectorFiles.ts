import type { SmallWebVectorFiles } from "@feed-reader/core";
import feedsUrl from "../../../core/src/small-web-vectors.bin?url&no-inline";
import wordsUrl from "../../../core/src/small-web-word-vectors.bin?url&no-inline";

async function loadBytes(url: string): Promise<Int8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't load ${url}: HTTP ${response.status}`);
  return new Int8Array(await response.arrayBuffer());
}

/** Loads the vectors from the files that come with the app. */
export class BundledSmallWebVectorFiles implements SmallWebVectorFiles {
  loadWords(): Promise<Int8Array> {
    return loadBytes(wordsUrl);
  }

  loadFeeds(): Promise<Int8Array> {
    return loadBytes(feedsUrl);
  }
}
