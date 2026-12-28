import { beforeEach, describe, expect, it } from "vitest";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { rssDocument } from "../../test-support/sample-feeds.ts";
import { FeedFetcher } from "../FeedFetcher.ts";
import { FeedParser } from "../FeedParser.ts";

const SITE_URL = "https://a.example/";
const FEED_URL = "https://a.example/feed";

describe("FeedFetcher", () => {
  let http: FakeHttp;
  let fetcher: FeedFetcher;

  beforeEach(() => {
    http = new FakeHttp();
    fetcher = new FeedFetcher(http, new FeedParser());
  });

  describe("find", () => {
    it("accepts a feed's own address, downloading it once", async () => {
      http.pages.set(FEED_URL, { body: rssDocument("Alpha") });
      const found = await fetcher.find("a.example/feed");
      expect(found).toMatchObject({ url: FEED_URL, parsed: { title: "Alpha" } });
      expect(http.requests).toHaveLength(1);
    });

    it("finds a page's feed, passing over its comments feed", async () => {
      http.pages.set(SITE_URL, {
        body: `<head><link rel="alternate" type="application/rss+xml" href="/comments/feed">
          <link rel="alternate" type="application/rss+xml" href="/feed"></head>`,
      });
      http.pages.set("https://a.example/comments/feed", { body: rssDocument("Comments on Alpha") });
      http.pages.set(FEED_URL, { body: rssDocument("Alpha") });
      expect((await fetcher.find(SITE_URL)).url).toBe(FEED_URL);
    });

    it("tries common addresses when the page doesn't link to a feed", async () => {
      http.pages.set(SITE_URL, { body: "<p>hello</p>" });
      http.pages.set("https://a.example/rss.xml", { body: rssDocument("Alpha") });
      expect((await fetcher.find(SITE_URL)).url).toBe("https://a.example/rss.xml");
    });

    it("explains why it failed", async () => {
      await expect(fetcher.find(SITE_URL)).rejects.toThrow("The site answered with HTTP 404");
      http.pages.set(SITE_URL, { body: "<p>hello</p>" });
      await expect(fetcher.find(SITE_URL)).rejects.toThrow("No feed found at https://a.example/");
      http.unreachable.add(SITE_URL);
      await expect(fetcher.find(SITE_URL)).rejects.toThrow("could not connect");
    });
  });

  describe("fetchIfChanged", () => {
    it("returns null when the feed hasn't changed", async () => {
      http.pages.set(FEED_URL, { body: rssDocument("Alpha"), headers: { etag: '"v1"' } });
      const first = await fetcher.fetchIfChanged(FEED_URL, { etag: null, lastModified: null });
      expect(first?.validators.etag).toBe('"v1"');
      expect(await fetcher.fetchIfChanged(FEED_URL, first!.validators)).toBeNull();
    });

    it("rejects a response that isn't a feed", async () => {
      http.pages.set(FEED_URL, { body: "<html>Please log in</html>" });
      const attempt = fetcher.fetchIfChanged(FEED_URL, { etag: null, lastModified: null });
      await expect(attempt).rejects.toThrow("The response isn't a feed");
    });
  });
});
