/** A feed that a search found. */
export interface FoundFeed {
  url: string;
  title: string;
  siteUrl: string | null;
  description: string | null;
  subscriberCount: number | null;
}

export type FeedSource = "feedly" | "small-web";
