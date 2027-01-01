import { inject, injectable } from "@needle-di/core";
import { vectorizeFeed } from "../src/small-web-feed-vector.ts";
import { FeedParser } from "../src/FeedParser.ts";
import { HttpFetcher } from "../src/HttpFetcher.ts";
import { SmallWebWordVectors } from "../src/SmallWebWordVectors.ts";
import type { IndexedFeed } from "./SmallWebFiles.ts";

const FEED_TIMEOUT_MS = 20_000;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_POSTS = 20;

function shorten(text: string | null): string | null {
  if (text === null || text.length <= MAX_DESCRIPTION_LENGTH) return text;
  return `${text.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd()}...`;
}

/** Downloads a feed to find out what it's about. */
@injectable()
export class SmallWebFeedReader {
  constructor(
    private readonly http = inject(HttpFetcher),
    private readonly words = inject(SmallWebWordVectors),
    private readonly parser = inject(FeedParser),
  ) {}

  async read(url: string): Promise<IndexedFeed> {
    const response = await this.http.get(url, { timeoutMs: FEED_TIMEOUT_MS });
    response.assertSuccess();
    const parsed = this.parser.parse(response.text(), response.finalUrl);
    const { title, siteUrl, posts } = parsed;
    const isSameHost = siteUrl !== null && new URL(siteUrl).host === new URL(url).host;
    const description = shorten(parsed.description);
    // Posts without a title or text have their address as the title.
    const titledPosts = posts.filter((post) => post.title !== post.url);
    const postTitles = titledPosts.slice(0, MAX_POSTS).map((post) => post.title);
    const vector = vectorizeFeed(this.words, { title, description }, postTitles);
    return { url, title, description, siteUrl: isSameHost ? null : siteUrl, vector };
  }
}
