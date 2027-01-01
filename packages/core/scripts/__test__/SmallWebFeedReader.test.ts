import { beforeEach, describe, expect, it } from "vitest";
import { vectorizeFeed } from "../../src/small-web-feed-vector.ts";
import { FeedParser } from "../../src/FeedParser.ts";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { readWordVectors } from "../../test-support/small-web.ts";
import { SmallWebFeedReader } from "../SmallWebFeedReader.ts";

const FEED_URL = "https://a.example/feed";
const words = readWordVectors();

function rss(channel: string): string {
  return `<?xml version="1.0"?><rss version="2.0"><channel>${channel}</channel></rss>`;
}

describe("SmallWebFeedReader", () => {
  let http: FakeHttp;
  let reader: SmallWebFeedReader;

  beforeEach(() => {
    http = new FakeHttp();
    reader = new SmallWebFeedReader(http, words, new FeedParser());
  });

  it("describes a feed, and what it's about", async () => {
    const posts = "<item><title>Roasting a chicken</title></item><item><title>Soup</title></item>";
    http.pages.set(FEED_URL, { body: rss(`<title>Ann</title><description>My kitchen</description>${posts}`) });
    const text = { title: "Ann", description: "My kitchen" };
    const vector = vectorizeFeed(words, text, ["Roasting a chicken", "Soup"]);
    expect(await reader.read(FEED_URL)).toEqual({ url: FEED_URL, ...text, siteUrl: null, vector });
  });

  it("only keeps the site's address if it's on another host", async () => {
    http.pages.set(FEED_URL, { body: rss("<title>A</title><link>https://a.example/blog</link>") });
    expect((await reader.read(FEED_URL)).siteUrl).toBeNull();
    http.pages.set(FEED_URL, { body: rss("<title>A</title><link>https://b.example/</link>") });
    expect((await reader.read(FEED_URL)).siteUrl).toBe("https://b.example/");
  });

  it("shortens a long description", async () => {
    http.pages.set(FEED_URL, { body: rss(`<title>A</title><description>${"a".repeat(301)}</description>`) });
    expect((await reader.read(FEED_URL)).description).toBe(`${"a".repeat(300)}...`);
  });

  it("only uses the titles of the latest 20 posts, and not addresses in place of titles", async () => {
    const cooking = "<item><title>Soup</title></item>".repeat(20);
    const untitled = "<item><link>https://a.example/astronomy</link></item>";
    const older = "<item><title>Astronomy</title></item>";
    http.pages.set(FEED_URL, { body: rss(`<title>A</title>${untitled}${cooking}${older}`) });
    const titles = Array.from({ length: 20 }, () => "Soup");
    const expected = vectorizeFeed(words, { title: "A", description: null }, titles);
    expect((await reader.read(FEED_URL)).vector).toEqual(expected);
  });

  it("fails if the site doesn't answer with a feed", async () => {
    await expect(reader.read(FEED_URL)).rejects.toThrow("HTTP 404");
    http.pages.set(FEED_URL, { body: "<html>Please log in</html>" });
    await expect(reader.read(FEED_URL)).rejects.toThrow("Unrecognized feed format");
  });
});
