import { inject, injectable } from "@needle-di/core";
import { action, computed, observable, observableRef, runInAction } from "mobx";
import pMap from "p-map";
import { ContentCache } from "./ContentCache.ts";
import { ContentQueue } from "./ContentQueue.ts";
import { FeedFetcher, type FetchedFeed } from "./FeedFetcher.ts";
import { type Feed, Library } from "./Library.ts";
import { LibrarySnapshots } from "./LibrarySnapshots.ts";
import { readOpml, writeOpml } from "./opml.ts";
import { describeError } from "./plain-text.ts";
import { normalizeFeedAddress } from "./web-address.ts";

const CONCURRENT_FETCHES = 6;

export interface RefreshProgress {
  done: number;
  total: number;
}

@injectable()
export class FeedStore {
  @observableRef accessor allFeeds: Feed[] = [];
  @observableRef accessor refreshProgress: RefreshProgress | null = null;
  /** Goes up whenever stored posts may have changed, so lists know to reload. */
  @observable accessor revision = 0;

  constructor(
    private readonly library = inject(Library),
    private readonly fetcher = inject(FeedFetcher),
    private readonly contents = inject(ContentCache),
    private readonly snapshots = inject(LibrarySnapshots),
    private readonly queue = inject(ContentQueue),
  ) {}

  @computed get feeds(): Feed[] {
    return this.allFeeds.filter((feed) => feed.removedAt === null);
  }

  @computed get removedFeeds(): Feed[] {
    return this.allFeeds.filter((feed) => feed.removedAt !== null);
  }

  @computed get isRefreshing(): boolean {
    return this.refreshProgress !== null;
  }

  async load(): Promise<void> {
    const allFeeds = await this.library.listFeeds();
    runInAction(() => {
      this.allFeeds = allFeeds;
      this.revision += 1;
    });
  }

  /** Makes lists reload after something other than a feed changed what they show. */
  @action reportPostsChanged(): void {
    this.revision += 1;
  }

  async addFeed(input: string): Promise<Feed> {
    const fetched = await this.fetcher.find(input);
    const alreadyAdded = this.feeds.find((feed) => feed.url === fetched.url);
    if (alreadyAdded) throw new Error(`You already have ${alreadyAdded.title}`);

    const feed = await this.library.subscribe({
      url: fetched.url,
      title: fetched.parsed.title,
      siteUrl: fetched.parsed.siteUrl,
    });
    await this.save(feed.id, fetched);
    await this.load();
    await this.queue.start({ retryFailed: false });
    return feed;
  }

  /** Returns how many feeds were new. */
  async importOpml(text: string): Promise<number> {
    const subscriptions = readOpml(text);
    if (subscriptions.length === 0) throw new Error("That file doesn't list any feeds");

    const activeUrls = new Set(this.feeds.map((feed) => feed.url));
    const addedFeeds: Feed[] = [];
    for (const subscription of subscriptions) {
      const url = normalizeFeedAddress(subscription.url);
      if (activeUrls.has(url)) continue;
      activeUrls.add(url);
      addedFeeds.push(await this.library.subscribe({ ...subscription, url }));
    }

    await this.load();
    await this.refresh(addedFeeds);
    return addedFeeds.length;
  }

  exportOpml(): string {
    return writeOpml(this.feeds);
  }

  async refreshAll(): Promise<void> {
    await this.snapshots.takeDaily();
    await this.refresh(this.feeds);
  }

  async refresh(feeds: Feed[]): Promise<void> {
    if (this.isRefreshing || feeds.length === 0) return;
    this.setProgress({ done: 0, total: feeds.length });
    try {
      await pMap(feeds, (feed) => this.refreshOne(feed), { concurrency: CONCURRENT_FETCHES });
    } finally {
      this.setProgress(null);
      await this.load();
    }
    await this.queue.start({ retryFailed: true });
  }

  async renameFeed(feedId: number, title: string): Promise<void> {
    await this.library.renameFeed(feedId, title.trim() || null);
    await this.load();
  }

  async removeFeed(feedId: number): Promise<void> {
    await this.library.removeFeed(feedId);
    await this.load();
  }

  async restoreFeed(feedId: number): Promise<void> {
    await this.library.restoreFeed(feedId);
    await this.load();
  }

  private async refreshOne(feed: Feed): Promise<void> {
    try {
      const fetched = await this.fetcher.fetchIfChanged(feed.url, feed);
      if (fetched) await this.save(feed.id, fetched);
      else await this.library.saveUnchangedFetch(feed.id);
    } catch (error) {
      await this.library.saveFetchError(feed.id, describeError(error));
    }
    const progress = this.refreshProgress;
    if (progress) this.setProgress({ ...progress, done: progress.done + 1 });
  }

  private async save(feedId: number, fetched: FetchedFeed): Promise<void> {
    // Content goes first: saving the validators first would skip it forever if this step then failed.
    const editedGuids = await this.contents.saveFeedContent(fetched.url, fetched.parsed.posts);
    await this.library.markContentOutdated(feedId, editedGuids);
    await this.library.saveFetchedFeed(feedId, fetched.parsed, fetched.validators);
  }

  @action private setProgress(progress: RefreshProgress | null): void {
    this.refreshProgress = progress;
  }
}
