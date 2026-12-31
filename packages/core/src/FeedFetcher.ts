import { inject, injectable } from "@needle-di/core";
import { discoverFeeds, type FetchFn } from "feedscout";
import { FeedParser, type ParsedFeed } from "./FeedParser.ts";
import { HttpFetcher } from "./HttpFetcher.ts";
import type { HttpResponse } from "./HttpResponse.ts";
import type { FeedValidators } from "./Library.ts";
import { describeError } from "./plain-text.ts";
import { normalizeFeedAddress } from "./web-address.ts";

export interface FetchedFeed {
  url: string;
  parsed: ParsedFeed;
  validators: FeedValidators;
}

/** Nothing at an address could be read as a feed, whether or not the site answered. */
export class FeedNotFoundError extends Error {}

const HTTP_NOT_MODIFIED = 304;

@injectable()
export class FeedFetcher {
  constructor(
    private readonly http = inject(HttpFetcher),
    private readonly parser = inject(FeedParser),
  ) {}

  /** Returns null when the feed hasn't changed since the validators were saved. */
  async fetchIfChanged(url: string, validators: FeedValidators): Promise<FetchedFeed | null> {
    const headers: Record<string, string> = {};
    if (validators.etag) headers["if-none-match"] = validators.etag;
    if (validators.lastModified) headers["if-modified-since"] = validators.lastModified;

    const response = await this.http.get(url, { headers });
    if (response.status === HTTP_NOT_MODIFIED) return null;
    response.assertSuccess();
    return this.readFeed(url, response);
  }

  /** Accepts either a feed's address or a page whose feed can be discovered. */
  async find(input: string): Promise<FetchedFeed> {
    try {
      return await this.discover(input);
    } catch (cause) {
      throw new FeedNotFoundError(describeError(cause), { cause });
    }
  }

  private async discover(input: string): Promise<FetchedFeed> {
    const url = normalizeFeedAddress(input);
    // feedscout reports an unreachable page as "no feeds", so the page is fetched here to surface the reason.
    const page = await this.http.get(url);
    page.assertSuccess();

    const responses = new Map([[page.finalUrl, page]]);
    const fetchFn: FetchFn = async (candidateUrl) => {
      const response = await this.http.get(candidateUrl);
      responses.set(candidateUrl, response);
      responses.set(response.finalUrl, response);
      return {
        url: response.finalUrl,
        status: response.status,
        headers: new Headers(response.headers),
        body: response.text(),
      };
    };
    const results = await discoverFeeds(
      { url: page.finalUrl, content: page.text(), headers: new Headers(page.headers), status: page.status },
      { fetchFn, stopOnFirstMethod: true },
    );

    const feeds = results.filter((result) => result.isValid);
    const isCommentsFeed = (feed: (typeof feeds)[number]) => /\bcomments\b/i.test(`${feed.title ?? ""} ${feed.url}`);
    const mainFeed = feeds.find((feed) => !isCommentsFeed(feed)) ?? feeds[0];
    if (!mainFeed) throw new Error(`No feed found at ${url}`);

    const response = responses.get(mainFeed.url) ?? (await this.http.get(mainFeed.url));
    return this.readFeed(mainFeed.url, response);
  }

  private readFeed(url: string, response: HttpResponse): FetchedFeed {
    let parsed: ParsedFeed;
    try {
      parsed = this.parser.parse(response.text(), response.finalUrl);
    } catch (cause) {
      throw new Error("The response isn't a feed", { cause });
    }
    const validators = {
      etag: response.headers["etag"] ?? null,
      lastModified: response.headers["last-modified"] ?? null,
    };
    return { url, parsed, validators };
  }
}
