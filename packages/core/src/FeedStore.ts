import { inject, injectable } from "@needle-di/core";
import { action, computed, flow, flowResult, observable, observableRef } from "mobx";
import pMap from "p-map";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { ContentCache } from "./ContentCache.ts";
import { ContentQueue } from "./ContentQueue.ts";
import { FeedFetcher, type FetchedFeed } from "./FeedFetcher.ts";
import { type Feed, Library } from "./Library.ts";
import { LibrarySnapshots } from "./LibrarySnapshots.ts";
import { mobxFlow } from "./mobx-flow.ts";
import { readOpml, writeOpml } from "./opml.ts";
import { describeError } from "./plain-text.ts";
import { normalizeFeedAddress } from "./web-address.ts";

const CONCURRENT_FETCHES = 6;

export interface RefreshProgress {
  done: number;
  total: number;
}

/** As much of a browser's `File` as importing needs. */
export interface TextFile {
  text(): Promise<string>;
}

@injectable()
export class FeedStore {
  @observableRef accessor allFeeds: Feed[] = [];
  @observableRef accessor refreshProgress: RefreshProgress | null = null;
  /** Goes up whenever stored posts may have changed, so lists know to reload. */
  @observable accessor revision = 0;
  readonly asyncStates = {
    load: new AsyncState(),
    addFeed: new AsyncState(),
    importOpml: new AsyncState(),
    refresh: new AsyncState(),
    renameFeed: new AsyncState(),
    removeFeed: new AsyncState(),
    restoreFeed: new AsyncState(),
  };

  /** Settles, without failing, once every refresh so far has finished. */
  private latestRefresh: Promise<unknown> = Promise.resolve();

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

  /** When a feed last answered, so it stays the same while there's no connection. */
  @computed get lastCheckedAt(): number | null {
    const times = this.feeds.map((feed) => feed.lastFetchedAt).filter((time) => time !== null);
    return times.length === 0 ? null : Math.max(...times);
  }

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchFeeds()));
  }

  /** Makes lists reload after something other than a feed changed what they show. */
  @action reportPostsChanged(): void {
    this.revision += 1;
  }

  addFeed(input: string): Promise<Outcome<Feed>> {
    return this.asyncStates.addFeed.run(() => this.findAndSubscribe(input));
  }

  /** The result is how many feeds were new. */
  importOpml(file: TextFile): Promise<Outcome<number>> {
    return this.asyncStates.importOpml.run(() => this.subscribeToAll(file));
  }

  exportOpml(): string {
    return writeOpml(this.feeds);
  }

  /** `retryFailed` also tries again to prepare posts that failed. */
  refreshAll({ retryFailed }: { retryFailed: boolean }): Promise<Outcome<void>> {
    return this.asyncStates.refresh.run(async () => {
      await this.snapshots.takeDaily();
      if (this.isRefreshing) return;
      await this.refresh(this.feeds, retryFailed);
    });
  }

  renameFeed(feedId: number, title: string): Promise<Outcome<void>> {
    const newTitle = title.trim() || null;
    return this.asyncStates.renameFeed.run(async () => {
      await this.library.renameFeed(feedId, newTitle);
      await flowResult(this.fetchFeeds());
    });
  }

  removeFeed(feedId: number): Promise<Outcome<void>> {
    return this.asyncStates.removeFeed.run(async () => {
      await this.library.removeFeed(feedId);
      await flowResult(this.fetchFeeds());
    });
  }

  restoreFeed(feedId: number): Promise<Outcome<void>> {
    return this.asyncStates.restoreFeed.run(async () => {
      await this.library.restoreFeed(feedId);
      await flowResult(this.fetchFeeds());
    });
  }

  @flow private *fetchFeeds() {
    this.allFeeds = yield* mobxFlow(this.library.listFeeds());
    this.revision += 1;
  }

  private async findAndSubscribe(input: string): Promise<Feed> {
    const fetched = await this.fetcher.find(input);
    const alreadyAdded = this.feeds.find((feed) => feed.url === fetched.url);
    if (alreadyAdded) throw new Error(`You already have ${alreadyAdded.title}`);

    const feed = await this.library.subscribe({
      url: fetched.url,
      title: fetched.parsed.title,
      siteUrl: fetched.parsed.siteUrl,
    });
    await this.save(feed.id, fetched);
    await flowResult(this.fetchFeeds());
    await this.queue.start({ retryFailed: false });
    return feed;
  }

  private async subscribeToAll(file: TextFile): Promise<number> {
    const subscriptions = readOpml(await file.text());
    if (subscriptions.length === 0) throw new Error("That file doesn't list any feeds");

    const activeUrls = new Set(this.feeds.map((feed) => feed.url));
    const addedFeeds: Feed[] = [];
    for (const subscription of subscriptions) {
      const url = normalizeFeedAddress(subscription.url);
      if (activeUrls.has(url)) continue;
      activeUrls.add(url);
      addedFeeds.push(await this.library.subscribe({ ...subscription, url }));
    }

    await flowResult(this.fetchFeeds());
    await this.refresh(addedFeeds, true);
    return addedFeeds.length;
  }

  /** Waits its turn, since feeds can be imported while the others are being refreshed. */
  private refresh(feeds: Feed[], retryFailed: boolean): Promise<void> {
    const refreshing = this.latestRefresh.then(() => this.fetchPosts(feeds, retryFailed));
    this.latestRefresh = refreshing.catch(() => {});
    return refreshing;
  }

  private async fetchPosts(feeds: Feed[], retryFailed: boolean): Promise<void> {
    if (feeds.length === 0) return;
    this.setProgress({ done: 0, total: feeds.length });
    try {
      await pMap(feeds, (feed) => this.refreshOne(feed), { concurrency: CONCURRENT_FETCHES });
    } finally {
      this.setProgress(null);
      await flowResult(this.fetchFeeds());
    }
    await this.queue.start({ retryFailed });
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
