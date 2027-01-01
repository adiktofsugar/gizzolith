import { inject, injectable } from "@needle-di/core";
import { FeedlySearch } from "./FeedlySearch.ts";
import { SmallWebSearch } from "./SmallWebSearch.ts";

export interface FoundFeed {
  url: string;
  title: string;
  siteUrl: string | null;
  description: string | null;
  subscriberCount: number | null;
}

export type FeedSource = "feedly" | "small-web";

/** Finds feeds by name or topic. */
@injectable()
export class FeedSearch {
  constructor(
    private readonly feedly = inject(FeedlySearch),
    private readonly smallWeb = inject(SmallWebSearch),
  ) {}

  search(query: string, source: FeedSource): Promise<FoundFeed[]> {
    return source === "feedly" ? this.feedly.search(query) : this.smallWeb.search(query);
  }
}
