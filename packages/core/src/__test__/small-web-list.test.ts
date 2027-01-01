import { expect, it } from "vitest";
import { formatSmallWebList, parseSmallWebList, type SmallWebFeed } from "../small-web-list.ts";

it("reads the feeds it wrote, one per line", () => {
  const feeds: SmallWebFeed[] = [
    { url: "https://a.example/feed", title: "A", description: "About A", siteUrl: "https://www.a.example/" },
    { url: "https://b.example/feed", title: null, description: null, siteUrl: null },
  ];
  const text = formatSmallWebList(feeds);
  expect(text.match(/\n/g)).toHaveLength(2);
  expect(parseSmallWebList(text)).toEqual(feeds);
});
