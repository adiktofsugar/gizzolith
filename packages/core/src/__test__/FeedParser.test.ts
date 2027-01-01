import { describe, expect, it } from "vitest";
import { FeedParser } from "../FeedParser.ts";

const FEED_URL = "https://blog.example/feed.xml";

describe("FeedParser", () => {
  const parser = new FeedParser();

  it("reads RSS, resolving links and preferring full content", () => {
    const feed = parser.parse(
      `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"
          xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
        <title>Ann &amp; Bob</title><link>/</link>
        <item><title><![CDATA[It&#8217;s <b>]]></title><link>/one</link><guid isPermaLink="false">g1</guid>
          <dc:creator>Ann</dc:creator><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
          <description>short</description><content:encoded><![CDATA[<p>full</p>]]></content:encoded></item>
      </channel></rss>`,
      FEED_URL,
    );
    expect(feed.title).toBe("Ann & Bob");
    expect(feed.siteUrl).toBe("https://blog.example/");
    expect(feed.posts).toEqual([
      {
        guid: "g1",
        url: "https://blog.example/one",
        title: "It\u2019s <b>",
        author: "Ann",
        publishedAt: Date.parse("2026-12-01T10:00:00Z"),
        html: "<p>full</p>",
      },
    ]);
  });

  it("reads Atom, turning HTML titles into text and inheriting the feed author", () => {
    const feed = parser.parse(
      `<feed xmlns="http://www.w3.org/2005/Atom"><title>At</title><id>f</id><author><name>Cy</name></author>
        <link rel="self" href="/feed.xml"/><link href="https://blog.example/"/>
        <entry><id>e1</id><title type="html">A &lt;em&gt;big&lt;/em&gt; day</title><link href="/e1"/>
          <updated>2026-12-02T00:00:00Z</updated><summary>sum</summary></entry></feed>`,
      FEED_URL,
    );
    expect(feed.siteUrl).toBe("https://blog.example/");
    expect(feed.posts[0]).toMatchObject({ title: "A big day", author: "Cy", url: "https://blog.example/e1", html: "sum" });
  });

  it("reads JSON Feed and escapes plain-text content", () => {
    const text = JSON.stringify({
      version: "https://jsonfeed.org/version/1.1",
      title: "J",
      items: [{ id: "1", url: "https://blog.example/1", content_text: "1 < 2 and more" }],
    });
    const post = parser.parse(text, FEED_URL).posts[0];
    expect(post).toMatchObject({ title: "1 < 2 and more", html: "1 &lt; 2 and more", publishedAt: null });
  });

  it.each([
    ["RSS", "<rss version='2.0'><channel><title>x</title><description>&lt;p&gt;A &amp;amp;\n B&lt;/p&gt;</description></channel></rss>"],
    ["Atom", "<feed xmlns='http://www.w3.org/2005/Atom'><title>x</title><id>f</id><subtitle>A &amp; B</subtitle></feed>"],
    ["JSON Feed", '{"version":"https://jsonfeed.org/version/1.1","title":"x","description":"A & B","items":[]}'],
  ])("reads the description of %s as plain text", (_, text) => {
    expect(parser.parse(text, FEED_URL).description).toBe("A & B");
  });

  it("drops links that aren't web addresses", () => {
    const text = `<rss version="2.0"><channel><title>x</title><item><title>t</title>
      <link>javascript:alert(1)</link></item></channel></rss>`;
    expect(parser.parse(text, FEED_URL).posts[0]?.url).toBeNull();
  });

  it("rejects a web page", () => {
    expect(() => parser.parse("<!doctype html><html><body>hi</body></html>", FEED_URL)).toThrow();
  });
});
