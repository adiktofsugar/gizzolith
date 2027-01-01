import { describe, expect, it } from "vitest";
import { buildSmallWeb, type ListedFeed, readWordVectors } from "../../test-support/small-web.ts";
import { buildSmallWebMinisearch } from "../small-web-minisearch.ts";
import { SmallWebFeedVectors } from "../SmallWebFeedVectors.ts";
import { SmallWebIndex } from "../SmallWebIndex.ts";

const words = readWordVectors();

/** Enough feeds with a word for it to count as a common one. */
function feedsAbout(topic: string): ListedFeed[] {
  return [1, 2, 3].map((number) => ({ url: `https://${topic}${number}.example/`, title: `${topic} ${number}` }));
}

async function search(feeds: ListedFeed[], query: string): Promise<string[]> {
  const index = await buildSmallWeb(words, feeds);
  return index.search(query).map((feed) => feed.url);
}

describe("SmallWebIndex", () => {
  it("describes what it finds", async () => {
    const feed = { url: "https://a.example/feed", title: "Wood", description: "About A", siteUrl: "https://b.example/" };
    const index = await buildSmallWeb(words, [feed]);
    expect(index.search("wood")).toEqual([{ ...feed, subscriberCount: null }]);
    expect(index.search("")).toEqual([]);
  });

  it("puts matches in the title first, and needs every word", async () => {
    const feeds = [
      { url: "https://a.example/", title: "Notes", description: "Rust and gardens" },
      { url: "https://b.example/", title: "Rust" },
      { url: "https://c.example/", title: "Trust" },
    ];
    expect(await search(feeds, "rust")).toEqual(["https://b.example/", "https://a.example/"]);
    expect(await search(feeds, "garden rust")).toEqual(["https://a.example/"]);
  });

  it("finds a feed that couldn't be read by its host, and ignores accents", async () => {
    const feeds = [{ url: "https://jvns.example/atom.xml" }, { url: "https://b.example/", title: "Café" }];
    expect(await search(feeds, "jvns")).toEqual(["https://jvns.example/atom.xml"]);
    expect(await search(feeds, "cafe")).toEqual(["https://b.example/"]);
  });

  it("finds feeds about the same thing in other words, after the ones that have the word", async () => {
    const related = { url: "https://a.example/", title: "Sawdust", description: "Carpentry and furniture making" };
    const unrelated = { url: "https://b.example/", title: "Stars", description: "Astronomy for everyone" };
    const found = await search([unrelated, related, ...feedsAbout("woodworking")], "woodworking");
    expect(found).toHaveLength(4);
    expect(found.at(-1)).toBe(related.url);
  });

  it("knows what a feed is about from its posts", async () => {
    const feed = { url: "https://a.example/", title: "Ann", postTitles: ["Roasting a chicken", "My best soup recipes"] };
    expect(await search([feed, ...feedsAbout("cooking")], "cooking")).toContain(feed.url);
    expect(await search([{ ...feed, postTitles: [] }, ...feedsAbout("cooking")], "cooking")).not.toContain(feed.url);
  });

  it("only looks for the meaning of words that are finished", async () => {
    const related = { url: "https://a.example/", title: "Sawdust", description: "Wood" };
    const feeds = [related, ...feedsAbout("woodworking")];
    expect(await search(feeds, "woodwork")).not.toContain(related.url);
    expect(await search(feeds, "woodworking")).toContain(related.url);
  });

  it("refuses vectors that are for another list", async () => {
    const feeds = [{ url: "https://a.example/", title: "A", description: null, siteUrl: null }];
    const noVectors = new SmallWebFeedVectors(words, new Int8Array());
    const minisearch = await buildSmallWebMinisearch(feeds);
    expect(() => new SmallWebIndex(feeds, noVectors, minisearch)).toThrow("0 vectors");
  });
});
