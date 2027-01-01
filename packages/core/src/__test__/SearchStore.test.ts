import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import type { ContentCache } from "../ContentCache.ts";
import type { ContentQueue } from "../ContentQueue.ts";
import type { FeedFetcher } from "../FeedFetcher.ts";
import { FeedStore } from "../FeedStore.ts";
import { type Feed, Library } from "../Library.ts";
import type { LibrarySnapshots } from "../LibrarySnapshots.ts";
import { SearchStore } from "../SearchStore.ts";

describe("SearchStore", () => {
  let library: Library;
  let feeds: FeedStore;
  let search: SearchStore;
  let garden: Feed;

  beforeEach(async () => {
    const databases = await MigratedDatabases.create();
    library = new Library(databases.library, new FakeClock());
    const unused = {} as FeedFetcher & ContentCache & LibrarySnapshots & ContentQueue;
    feeds = new FeedStore(library, unused, unused, unused, unused);
    search = new SearchStore(library, feeds);

    garden = await library.subscribe({ url: "https://garden.example/feed", title: "Garden", siteUrl: null });
    const posts = [
      samplePost("Garden in spring", { publishedAt: 1000 }),
      samplePost("Garden in autumn", { publishedAt: 2000 }),
      samplePost("Compost", { publishedAt: 3000 }),
    ];
    await library.saveFetchedFeed(garden.id, sampleFeed("Garden", posts), { etag: null, lastModified: null });
    await feeds.load();
    await search.load();
  });

  function find(query: string): string[] {
    search.setQuery(query);
    return search.results.map((result) =>
      result.type === "feed" ? `feed: ${result.feed.title}` : `post: ${result.post.title}`,
    );
  }

  it("finds feeds and posts, with newer posts first", () => {
    expect(find("garden")).toEqual(["feed: Garden", "post: Garden in autumn", "post: Garden in spring"]);
    expect(find("compots")).toEqual(["post: Compost"]);
    expect(find("")).toEqual([]);
  });

  it.each(["compots", "cmpst", "conpost", "Cómpost"])("finds Compost first for '%s'", (query) => {
    expect(find(query)[0]).toBe("post: Compost");
  });

  it("needs every word to match, in any order", () => {
    expect(find("autumn gardne")).toEqual(["post: Garden in autumn"]);
    expect(find("autumn zebra")).toEqual([]);
  });

  it("finds a feed by its custom name", async () => {
    await feeds.renameFeed(garden.id, "Allotment");
    expect(find("allotment")).toEqual(["feed: Allotment"]);
  });

  it("leaves out removed feeds and their posts", async () => {
    await feeds.removeFeed(garden.id);
    await search.load();
    expect(find("garden")).toEqual([]);
  });

  it("limits how many it lists", async () => {
    const posts = Array.from({ length: 60 }, (_, index) => samplePost(`Tomato ${index}`));
    await library.saveFetchedFeed(garden.id, sampleFeed("Garden", posts), { etag: null, lastModified: null });
    await search.load();
    expect(find("tomato")).toHaveLength(50);
  });
});
