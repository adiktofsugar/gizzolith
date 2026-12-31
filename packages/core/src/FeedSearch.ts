import { inject, injectable } from "@needle-di/core";
import { z } from "zod";
import { HttpFetcher } from "./HttpFetcher.ts";
import { decodeEntities, describeError, htmlToText } from "./plain-text.ts";
import { resolveWebUrl } from "./web-address.ts";

export interface FoundFeed {
  url: string;
  title: string;
  siteUrl: string | null;
  description: string | null;
  subscriberCount: number | null;
}

const SEARCH_URL = "https://cloud.feedly.com/v3/search/feeds";
const MAX_RESULTS = 20;
const FEED_ID_PREFIX = "feed/";

const FeedlyFeed = z.object({
  feedId: z.string(),
  title: z.string().nullish(),
  website: z.string().nullish(),
  description: z.string().nullish(),
  subscribers: z.number().nullish(),
});
const FeedlyAnswer = z.object({ results: z.array(FeedlyFeed) });

/** Finds feeds by name or topic. Feedly doesn't document this search, so it could change or start needing a token. */
@injectable()
export class FeedSearch {
  constructor(private readonly http = inject(HttpFetcher)) {}

  async search(query: string): Promise<FoundFeed[]> {
    try {
      const feeds = await this.askFeedly(query);
      // Feedly finds nothing for "node.js", but plenty for "node js".
      const spacedQuery = query.replaceAll(".", " ").trim();
      const canRetry = spacedQuery !== "" && spacedQuery !== query;
      if (feeds.length > 0 || !canRetry) return feeds;
      return await this.askFeedly(spacedQuery);
    } catch (cause) {
      const reason = describeError(cause);
      throw new Error(`Couldn't search Feedly: ${reason}. You can still add a feed by its address.`, { cause });
    }
  }

  private async askFeedly(query: string): Promise<FoundFeed[]> {
    const encodedQuery = encodeURIComponent(query);
    const response = await this.http.get(`${SEARCH_URL}?query=${encodedQuery}&count=${MAX_RESULTS}`);
    response.assertSuccess();

    // Feedly's terms require keeping its order.
    const { results } = this.readAnswer(response.text());
    return results.map(describeFeed).filter((feed) => feed !== null);
  }

  private readAnswer(text: string): z.infer<typeof FeedlyAnswer> {
    try {
      return FeedlyAnswer.parse(JSON.parse(text));
    } catch (cause) {
      // The parsers' own messages are about JSON, which means nothing to a reader.
      throw new Error("it sent an unexpected answer", { cause });
    }
  }
}

function describeFeed(feed: z.infer<typeof FeedlyFeed>): FoundFeed | null {
  if (!feed.feedId.startsWith(FEED_ID_PREFIX)) return null;
  const address = feed.feedId.slice(FEED_ID_PREFIX.length);
  const url = resolveWebUrl(address, SEARCH_URL);
  if (!url) return null;

  const title = decodeEntities(feed.title ?? "");
  const description = htmlToText(feed.description ?? "");
  return {
    url,
    title: title || url,
    siteUrl: resolveWebUrl(feed.website ?? undefined, url),
    description: description || null,
    subscriberCount: feed.subscribers ?? null,
  };
}
