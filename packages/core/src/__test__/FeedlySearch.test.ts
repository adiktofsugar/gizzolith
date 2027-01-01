import { beforeEach, describe, expect, it } from "vitest";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { FeedlySearch } from "../FeedlySearch.ts";

const SEARCH_ADDRESS = "https://cloud.feedly.com/v3/search/feeds?query=r%26b%20music&count=20";

describe("FeedlySearch", () => {
  let http: FakeHttp;
  let search: FeedlySearch;

  beforeEach(() => {
    http = new FakeHttp();
    search = new FeedlySearch(http);
  });

  it("describes the feeds it can add, in the order they came", async () => {
    const results = [
      {
        feedId: "feed/http://b.example/rss?a=1",
        title: "B &amp; Co",
        website: "https://b.example",
        description: "<p>All about B</p>",
        subscribers: 12,
      },
      { feedId: "topic/music", title: "Not a feed" },
      { feedId: "feed/https://a.example/feed", website: "javascript:alert(1)" },
    ];
    http.pages.set(SEARCH_ADDRESS, { body: JSON.stringify({ results }) });

    expect(await search.search("r&b music")).toEqual([
      {
        url: "http://b.example/rss?a=1",
        title: "B & Co",
        siteUrl: "https://b.example/",
        description: "All about B",
        subscriberCount: 12,
      },
      {
        url: "https://a.example/feed",
        title: "https://a.example/feed",
        siteUrl: null,
        description: null,
        subscriberCount: null,
      },
    ]);
  });

  it("tries again without dots when nothing is found", async () => {
    const addressOf = (query: string) => `https://cloud.feedly.com/v3/search/feeds?query=${query}&count=20`;
    const results = [{ feedId: "feed/https://a.example/feed", title: "Node.js Blog" }];
    http.pages.set(addressOf("node.js"), { body: '{"results":[]}' });
    http.pages.set(addressOf("node%20js"), { body: JSON.stringify({ results }) });
    expect(await search.search("node.js")).toMatchObject([{ title: "Node.js Blog" }]);

    http.pages.set(addressOf("nothing"), { body: '{"results":[]}' });
    expect(await search.search("nothing")).toEqual([]);
    expect(http.requests).toHaveLength(3);
  });

  it.each([
    ["refuses", { status: 401 }, "The site answered with HTTP 401"],
    ["doesn't send JSON", { body: "<html>" }, "it sent an unexpected answer"],
    ["changes its answers", { body: '{"feeds":[]}' }, "it sent an unexpected answer"],
  ])("says so when Feedly %s", async (_, page, reason) => {
    http.pages.set(SEARCH_ADDRESS, page);
    const message = `Couldn't search Feedly: ${reason}. You can still add a feed by its address.`;
    await expect(search.search("r&b music")).rejects.toThrow(message);
  });
});
