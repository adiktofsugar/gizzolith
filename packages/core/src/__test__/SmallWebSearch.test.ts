import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SmallWebFeed } from "../small-web-list.ts";
import { SmallWebSearch } from "../SmallWebSearch.ts";

function listedFeed(url: string, title: string | null, description: string | null = null): SmallWebFeed {
  return { url, title, description, siteUrl: null };
}

describe("SmallWebSearch", () => {
  const load = vi.fn<() => Promise<SmallWebFeed[]>>();
  let search: SmallWebSearch;

  beforeEach(() => {
    load.mockReset();
    search = new SmallWebSearch({ load });
  });

  async function findUrls(query: string): Promise<string[]> {
    const feeds = await search.search(query);
    return feeds.map((feed) => feed.url);
  }

  it("describes what it finds", async () => {
    load.mockResolvedValue([
      { url: "https://a.example/feed", title: "Wood", description: "About A", siteUrl: "https://www.a.example/" },
    ]);
    expect(await search.search("wood")).toEqual([
      {
        url: "https://a.example/feed",
        title: "Wood",
        description: "About A",
        siteUrl: "https://www.a.example/",
        subscriberCount: null,
      },
    ]);
  });

  it("puts matches in the title first, and needs every word", async () => {
    load.mockResolvedValue([
      listedFeed("https://a.example/feed", "Notes", "Rust and gardens"),
      listedFeed("https://b.example/feed", "Rust"),
      listedFeed("https://c.example/feed", "Trust"),
    ]);
    expect(await findUrls("rust")).toEqual(["https://b.example/feed", "https://a.example/feed"]);
    expect(await findUrls("garden rust")).toEqual(["https://a.example/feed"]);
  });

  it("finds a feed that couldn't be read by its host, and ignores accents", async () => {
    load.mockResolvedValue([listedFeed("https://jvns.example/atom.xml", null), listedFeed("https://b.example/", "Café")]);
    expect(await search.search("jvns")).toMatchObject([{ title: "https://jvns.example/atom.xml" }]);
    expect(await findUrls("cafe")).toEqual(["https://b.example/"]);
  });

  it("only loads the list once, when it's first needed", async () => {
    load.mockResolvedValue([]);
    expect(load).not.toHaveBeenCalled();
    await search.search("a");
    await search.search("b");
    expect(load).toHaveBeenCalledOnce();
  });
});
