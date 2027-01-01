import { inject, injectable } from "@needle-di/core";
import MiniSearch from "minisearch";
import type { FoundFeed } from "./FeedSearch.ts";
import type { SmallWebFeed } from "./small-web-list.ts";
import { SmallWebList } from "./SmallWebList.ts";

const MAX_RESULTS = 20;

interface SearchableFeed {
  url: string;
  title: string;
  host: string;
  description: string;
}

interface SmallWebIndex {
  words: MiniSearch<SearchableFeed>;
  feedsByUrl: Map<string, SmallWebFeed>;
}

function normalizeWord(word: string): string {
  const withoutAccents = word.normalize("NFD").replace(/\p{Diacritic}/gu, "");
  return withoutAccents.toLowerCase();
}

function describeForSearch({ url, title, description }: SmallWebFeed): SearchableFeed {
  const { host } = new URL(url);
  return { url, title: title ?? "", host, description: description ?? "" };
}

/** Finds feeds in Kagi's Small Web list, without asking a server. */
@injectable()
export class SmallWebSearch {
  private index: Promise<SmallWebIndex> | null = null;

  constructor(private readonly list = inject(SmallWebList)) {}

  async search(query: string): Promise<FoundFeed[]> {
    this.index ??= this.buildIndex();
    const { words, feedsByUrl } = await this.index;
    const matches = words.search(query).slice(0, MAX_RESULTS);
    const feeds = matches.map((match) => feedsByUrl.get(match.id)).filter((feed) => feed !== undefined);
    return feeds.map(({ url, title, description, siteUrl }) => ({
      url,
      title: title ?? url,
      siteUrl,
      description,
      subscriberCount: null,
    }));
  }

  private async buildIndex(): Promise<SmallWebIndex> {
    const feeds = await this.list.load();
    const words = new MiniSearch<SearchableFeed>({
      idField: "url",
      fields: ["title", "host", "description"],
      processTerm: normalizeWord,
      searchOptions: { boost: { title: 3, host: 2 }, prefix: true, combineWith: "AND" },
    });
    // It pauses between chunks, so the page doesn't freeze.
    await words.addAllAsync(feeds.map(describeForSearch), { chunkSize: 1000 });
    return { words, feedsByUrl: new Map(feeds.map((feed) => [feed.url, feed])) };
  }
}
