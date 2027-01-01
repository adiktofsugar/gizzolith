import { InjectionToken } from "@needle-di/core";
import MiniSearch from "minisearch";
import { normalizeWord } from "./normalize-word.ts";
import { SMALL_WEB_FEEDS } from "./small-web-data.ts";
import type { SmallWebFeed } from "./small-web-list.ts";

interface SearchableFeed {
  /** Its position in the list. */
  id: number;
  title: string;
  host: string;
  description: string;
}

function describeForSearch({ url, title, description }: SmallWebFeed, id: number): SearchableFeed {
  const { host } = new URL(url);
  return { id, title: title ?? "", host, description: description ?? "" };
}

/** Finds the feeds that have the words of a search. Its ids are the feeds' positions. */
export async function buildSmallWebMinisearch(feeds: SmallWebFeed[]): Promise<MiniSearch<SearchableFeed>> {
  const minisearch = new MiniSearch<SearchableFeed>({
    fields: ["title", "host", "description"],
    processTerm: normalizeWord,
    searchOptions: {
      boost: { title: 3, host: 2 },
      // Half of the list has a word that starts with "a".
      prefix: (word) => word.length > 1,
      combineWith: "AND",
    },
  });
  // It pauses between chunks, so the page doesn't freeze.
  await minisearch.addAllAsync(feeds.map(describeForSearch), { chunkSize: 1000 });
  return minisearch;
}

export const SMALL_WEB_MINISEARCH = new InjectionToken<MiniSearch<SearchableFeed>>("SMALL_WEB_MINISEARCH", {
  async: true,
  factory: async (container) => buildSmallWebMinisearch(await container.getAsync(SMALL_WEB_FEEDS)),
});
