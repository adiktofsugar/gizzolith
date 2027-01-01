import { inject, injectable } from "@needle-di/core";
import Fuse, { type IFuseOptions } from "fuse.js";
import { action, computed, flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { FeedStore } from "./FeedStore.ts";
import { type Feed, Library, type PostTitle } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";

const MAX_RESULTS = 50;

export type SearchResult = { type: "feed"; feed: Feed } | { type: "post"; post: PostTitle };

function titleOf(result: SearchResult): string {
  return result.type === "feed" ? result.feed.title : result.post.title;
}

const FUZZY_OPTIONS: IFuseOptions<SearchResult> = {
  keys: [{ name: "title", getFn: titleOf }],
  // Otherwise words far into a long title wouldn't match.
  ignoreLocation: true,
  ignoreDiacritics: true,
  // Matches each word by itself, so they can be in any order.
  useTokenSearch: true,
  tokenMatch: "all",
  // Stricter than the default, which matches nearly anything, but loose enough for "grdn" to find "garden".
  threshold: 0.5,
};

/** Finds feeds and posts by title, from any page. */
@injectable()
export class SearchStore {
  @observable accessor query = "";
  @observable accessor isLoaded = false;
  readonly asyncStates = { load: new AsyncState() };

  @observableRef private accessor postTitles: PostTitle[] = [];

  constructor(
    private readonly library = inject(Library),
    private readonly feeds = inject(FeedStore),
  ) {}

  /** Best first. Between equally good matches, feeds come before posts, and newer posts before older ones. */
  @computed get results(): SearchResult[] {
    const query = this.query.trim();
    // Without a query, Fuse would list everything.
    if (!query) return [];
    const matches = this.fuse.search(query, { limit: MAX_RESULTS });
    return matches.map((match) => match.item);
  }

  @action setQuery(query: string): void {
    this.query = query;
  }

  /** Brings the post titles up to date. Feeds always are. */
  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchTitles()));
  }

  @computed private get fuse(): Fuse<SearchResult> {
    const feeds = this.feeds.feeds.map((feed): SearchResult => ({ type: "feed", feed }));
    const posts = this.postTitles.map((post): SearchResult => ({ type: "post", post }));
    return new Fuse([...feeds, ...posts], FUZZY_OPTIONS);
  }

  @flow private *fetchTitles() {
    this.postTitles = yield* mobxFlow(this.library.listPostTitles());
    this.isLoaded = true;
  }
}
