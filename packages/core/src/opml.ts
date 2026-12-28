import { generateOpml, parseOpml } from "feedsmith";

export interface FeedSubscription {
  url: string;
  title: string | null;
  siteUrl: string | null;
}

interface Outline {
  text?: string;
  title?: string;
  xmlUrl?: string;
  htmlUrl?: string;
  outlines?: Outline[];
}

function collectFeeds(outlines: Outline[]): FeedSubscription[] {
  return outlines.flatMap((outline) => {
    const nestedFeeds = collectFeeds(outline.outlines ?? []);
    if (!outline.xmlUrl) return nestedFeeds;
    const feed = {
      url: outline.xmlUrl,
      title: outline.title || outline.text || null,
      siteUrl: outline.htmlUrl || null,
    };
    return [feed, ...nestedFeeds];
  });
}

export function readOpml(text: string): FeedSubscription[] {
  const opml = parseOpml(text);
  return collectFeeds((opml.body?.outlines ?? []) as Outline[]);
}

export function writeOpml(feeds: FeedSubscription[]): string {
  const outlines = feeds.map((feed) => ({
    type: "rss",
    text: feed.title ?? feed.url,
    title: feed.title ?? feed.url,
    xmlUrl: feed.url,
    htmlUrl: feed.siteUrl ?? undefined,
  }));
  return generateOpml({ head: { title: "Feeds" }, body: { outlines } });
}
