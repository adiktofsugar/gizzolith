import { inject, injectable } from "@needle-di/core";
import { compareStructural, flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { Library, type ListedPost, type PostFilter } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";

const PAGE_SIZE = 100;

export class PostListStore {
  @observableRef accessor posts: ListedPost[] = [];
  @observable accessor hasMore = false;
  @observable accessor isLoaded = false;
  readonly asyncStates = { show: new AsyncState(), showMore: new AsyncState() };

  private filter: PostFilter = {};
  private limit = PAGE_SIZE;
  private latestRequest = 0;

  constructor(private readonly library: Library) {}

  /** A filter that's new starts with one page, or more if that's what it takes to have `minCount` posts. */
  show(filter: PostFilter, minCount = 0): Promise<Outcome<void>> {
    const isSameFilter = compareStructural(filter, this.filter);
    if (!isSameFilter) this.limit = Math.max(PAGE_SIZE, minCount);
    this.filter = filter;
    return this.asyncStates.show.run(() => flowResult(this.reload()));
  }

  showMore(): Promise<Outcome<void>> {
    // Counted from what's listed, so trying again after a failure doesn't skip ahead.
    this.limit = this.posts.length + PAGE_SIZE;
    return this.asyncStates.showMore.run(() => flowResult(this.reload()));
  }

  @flow private *reload() {
    this.latestRequest += 1;
    const request = this.latestRequest;
    const limit = this.limit;
    const rows = yield* mobxFlow(this.library.listPosts(this.filter, limit + 1));

    // While typing, an earlier query can finish after a later one.
    if (request !== this.latestRequest) return;
    this.posts = rows.slice(0, limit);
    this.hasMore = rows.length > limit;
    this.isLoaded = true;
    // Either operation brings the whole list up to date.
    this.asyncStates.show.clearError();
    this.asyncStates.showMore.clearError();
  }
}

/** Each view needs its own store, whereas injected services are shared. */
@injectable()
export class PostListStoreFactory {
  constructor(private readonly library = inject(Library)) {}

  create(): PostListStore {
    return new PostListStore(this.library);
  }
}
