import { inject, injectable } from "@needle-di/core";
import { observable, observableRef, runInAction } from "mobx";
import { Library, type Post, type PostFilter } from "./Library.ts";

const PAGE_SIZE = 100;

export class PostListStore {
  @observableRef accessor posts: Post[] = [];
  @observable accessor hasMore = false;
  @observable accessor isLoaded = false;

  private filter: PostFilter = {};
  private limit = PAGE_SIZE;
  private latestRequest = 0;

  constructor(private readonly library: Library) {}

  async show(filter: PostFilter): Promise<void> {
    const isSameFilter = filter.text === this.filter.text && filter.feedId === this.filter.feedId;
    if (!isSameFilter) this.limit = PAGE_SIZE;
    this.filter = filter;
    await this.reload();
  }

  async showMore(): Promise<void> {
    this.limit += PAGE_SIZE;
    await this.reload();
  }

  private async reload(): Promise<void> {
    const request = ++this.latestRequest;
    const limit = this.limit;
    const rows = await this.library.listPosts(this.filter, limit + 1);

    // While typing, an earlier query can finish after a later one.
    if (request !== this.latestRequest) return;
    runInAction(() => {
      this.posts = rows.slice(0, limit);
      this.hasMore = rows.length > limit;
      this.isLoaded = true;
    });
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
