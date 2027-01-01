import { inject, injectable } from "@needle-di/core";
import type { FoundFeed } from "./found-feed.ts";
import { SMALL_WEB_FEEDS } from "./small-web-data.ts";
import type { SmallWebFeed } from "./small-web-list.ts";
import { SMALL_WEB_MINISEARCH } from "./small-web-minisearch.ts";
import { SmallWebFeedVectors } from "./SmallWebFeedVectors.ts";

// Keeps the first few of one ranking from outweighing everything that's in both. 60 is the usual choice.
const RANK_OFFSET = 60;
const MIN_FEEDS_WITH_WORD = 3;

/** Puts what's near the top of several rankings first. Their own scores can't be compared with each other. */
function mergeRankings(rankings: number[][]): number[] {
  const scores = new Map<number, number>();
  for (const ranking of rankings) {
    for (const [rank, id] of ranking.entries()) {
      const score = 1 / (RANK_OFFSET + rank);
      scores.set(id, (scores.get(id) ?? 0) + score);
    }
  }
  const byScore = [...scores].sort(([, a], [, b]) => b - a);
  return byScore.map(([id]) => id);
}

/** Finds feeds in Kagi's Small Web list, fast enough to search for every letter that's typed. */
@injectable()
export class SmallWebIndex {
  constructor(
    private readonly feeds = inject(SMALL_WEB_FEEDS),
    private readonly vectors = inject(SmallWebFeedVectors),
    private readonly minisearch = inject(SMALL_WEB_MINISEARCH),
  ) {
    // Each feed's vector is only known by its position.
    if (vectors.count !== feeds.length) {
      throw new Error(`There are ${feeds.length} Small Web feeds, but ${vectors.count} vectors`);
    }
  }

  /** Best first: the feeds that have the words, and the ones about the same thing. */
  search(query: string): FoundFeed[] {
    const withWords = this.minisearch.search(query).map((match): number => match.id);
    const similar = this.vectors.findSimilar(this.keepCommonWords(query));
    const positions = mergeRankings([withWords, similar]);
    return positions.map((position) => this.describe(this.feeds[position]!));
  }

  /**
   * The vectors of half-typed words, rare names and typos come from how they're spelled, so they find feeds that have
   * nothing to do with them.
   */
  private keepCommonWords(query: string): string {
    const words = query.split(/\s+/);
    const commonWords = words.filter((word) => {
      const feedsWithWord = this.minisearch.search(word, { prefix: false });
      return feedsWithWord.length >= MIN_FEEDS_WITH_WORD;
    });
    return commonWords.join(" ");
  }

  private describe({ url, title, description, siteUrl }: SmallWebFeed): FoundFeed {
    return { url, title: title ?? url, siteUrl, description, subscriberCount: null };
  }
}
