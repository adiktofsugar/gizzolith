import { inject, injectable, injectAsync } from "@needle-di/core";
import { action, computed, flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { FeedNotFoundError } from "./FeedFetcher.ts";
import { FeedlySearch } from "./FeedlySearch.ts";
import { FeedStore, type TextFile } from "./FeedStore.ts";
import type { FeedSource, FoundFeed } from "./found-feed.ts";
import type { Feed } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";
import { SharedText } from "./SharedText.ts";
import { SmallWebIndex } from "./SmallWebIndex.ts";
import { findWebAddress, hasWebScheme, looksLikeWebAddress } from "./web-address.ts";

export interface SearchResults {
  query: string;
  feeds: FoundFeed[];
}

const RESULTS_PAGE_SIZE = 20;

function withoutScheme(url: string): string {
  return url.replace(/^https?:/, "");
}

/** The dialog for adding feeds. It's shared because a link from another app can open it on any page. */
@injectable()
export class AddFeedStore {
  @observable accessor isOpen = false;
  /** What's typed: an address, or a name or topic to search for. */
  @observable accessor address = "";
  /** What the latest success added. */
  @observable accessor addedMessage: string | null = null;
  /** Where to search. */
  @observable accessor source: FeedSource = "feedly";
  @observableRef accessor smallWeb: SmallWebIndex | null = null;
  /** Why what looked like an address was searched for instead. */
  @observableRef accessor addressError: unknown = null;
  /** The search result that's being added, or that was last. Null when the latest work was something else. */
  @observableRef accessor chosenFeed: FoundFeed | null = null;
  readonly asyncStates = { search: new AsyncState(), loadSmallWeb: new AsyncState(), receiveShared: new AsyncState() };

  @observableRef private accessor feedlyResults: SearchResults | null = null;
  @observable private accessor shownCount = RESULTS_PAGE_SIZE;
  /** Results that were added. Their feeds can end up with other addresses, because of redirects. */
  private readonly addedUrls = observable.set<string>();

  constructor(
    private readonly feeds = inject(FeedStore),
    private readonly sharedText = inject(SharedText),
    private readonly feedly = inject(FeedlySearch),
    private readonly loadSmallWebIndex = injectAsync(SmallWebIndex, { lazy: true }),
  ) {}

  @computed get isWorking(): boolean {
    return this.operations.some((operation) => operation.isLoading);
  }

  @computed get error(): unknown {
    const failed = [...this.operations, this.asyncStates.loadSmallWeb].find((operation) => operation.error !== null);
    return failed?.error ?? null;
  }

  @computed get looksLikeAddress(): boolean {
    return looksLikeWebAddress(this.address);
  }

  /** Feedly's are from the latest search. The Small Web list's follow what's typed. */
  @computed get searchResults(): SearchResults | null {
    return this.source === "feedly" ? this.feedlyResults : this.smallWebResults;
  }

  @computed get shownFeeds(): FoundFeed[] {
    return this.searchResults?.feeds.slice(0, this.shownCount) ?? [];
  }

  @computed get hasMoreFeeds(): boolean {
    return (this.searchResults?.feeds.length ?? 0) > this.shownCount;
  }

  isAdded(found: FoundFeed): boolean {
    if (this.addedUrls.has(found.url)) return true;
    // Searches often list the http address of a feed that redirects to https.
    const address = withoutScheme(found.url);
    return this.feeds.feeds.some((feed) => withoutScheme(feed.url) === address);
  }

  @action open(): void {
    this.isOpen = true;
  }

  /** The result is cleared here rather than on opening, so one that arrives while it's closed is there next time. */
  @action close(): void {
    this.isOpen = false;
    this.clearResult();
    this.clearSearch();
    this.addedUrls.clear();
  }

  @action setAddress(address: string): void {
    this.address = address;
    if (this.source === "small-web") this.showFirstFeeds();
  }

  @action showMoreFeeds(): void {
    this.shownCount += RESULTS_PAGE_SIZE;
  }

  /** Searches there for what's typed, so that the sources can be compared. */
  async setSource(source: FeedSource): Promise<void> {
    if (source === this.source) return;
    this.changeSource(source);
    const query = this.address.trim();
    if (source === "small-web") {
      await this.loadSmallWeb();
      return;
    }
    // Nobody asked to send an address to Feedly, and it may be private.
    const isSearch = query !== "" && !looksLikeWebAddress(query);
    if (isSearch && this.feedlyResults?.query !== query) await flowResult(this.searchFeedly(query));
  }

  /** Adds an address, or searches when there's no feed there. */
  submit(): Promise<void> {
    return flowResult(this.addOrSearch());
  }

  addFound(found: FoundFeed): Promise<void> {
    return flowResult(this.addFoundFeed(found));
  }

  add(): Promise<Outcome<Feed>> {
    return flowResult(this.addAddress());
  }

  importOpml(file: TextFile): Promise<void> {
    return flowResult(this.importFile(file));
  }

  /** Adds what other apps share from now on, and what they shared to start this one. */
  startReceiving(): Promise<Outcome<void>> {
    return this.receive(async () => {
      await this.sharedText.onArrival(() => void this.receive(() => this.addShared()));
      await this.addShared();
    });
  }

  private get operations(): AsyncState[] {
    const { addFeed, importOpml } = this.feeds.asyncStates;
    return [addFeed, importOpml, this.asyncStates.search, this.asyncStates.receiveShared];
  }

  @computed private get smallWebResults(): SearchResults | null {
    const query = this.address.trim();
    if (this.smallWeb === null || query === "" || hasWebScheme(query)) return null;
    const feeds = this.smallWeb.search(query);
    // It may not be meant as a search, so finding nothing isn't worth mentioning.
    if (feeds.length === 0 && looksLikeWebAddress(query)) return null;
    return { query, feeds };
  }

  private async loadSmallWeb(): Promise<void> {
    if (this.smallWeb !== null) return;
    await this.asyncStates.loadSmallWeb.run(() => flowResult(this.fetchSmallWeb()));
  }

  private async receive(operation: () => Promise<void>): Promise<Outcome<void>> {
    const outcome = await this.asyncStates.receiveShared.run(operation);
    // Nothing else would show why sharing did nothing.
    if (!outcome.isOk) this.open();
    return outcome;
  }

  private async addShared(): Promise<void> {
    const texts = await this.sharedText.take();
    for (const text of texts) {
      this.open();
      // Without a link it could still be a bare domain. If it isn't, adding it says so, rather than sending what may be
      // private text to a search engine.
      this.setAddress(findWebAddress(text) ?? text.trim());
      await this.add();
    }
  }

  @flow private *fetchSmallWeb() {
    this.smallWeb = yield* mobxFlow(this.loadSmallWebIndex());
  }

  @flow private *addOrSearch() {
    const input = this.address.trim();
    if (!input) return;
    if (!looksLikeWebAddress(input)) {
      yield* mobxFlow(flowResult(this.search(input)));
      return;
    }

    const outcome = yield* mobxFlow(this.add());
    const isMissing = !outcome.isOk && outcome.error instanceof FeedNotFoundError;
    // A full address can't be a name or topic, and it may be private.
    if (!isMissing || hasWebScheme(input)) return;
    yield* mobxFlow(flowResult(this.search(input)));
    this.addressError = outcome.error;
  }

  @flow private *addAddress() {
    const { address } = this;
    this.clearResult();
    this.clearSearch();
    const outcome = yield* mobxFlow(this.feeds.addFeed(address));
    if (!outcome.isOk) return outcome;
    // Another address may have been typed or shared in the meantime.
    if (this.address === address) this.address = "";
    this.addedMessage = `Added ${outcome.result.title}`;
    return outcome;
  }

  @flow private *search(query: string) {
    if (this.source === "feedly") yield* mobxFlow(flowResult(this.searchFeedly(query)));
    // The results are already there, unless loading the list failed.
    else yield* mobxFlow(this.loadSmallWeb());
  }

  @flow private *searchFeedly(query: string) {
    this.clearResult();
    this.clearSearch();
    const outcome = yield* mobxFlow(this.asyncStates.search.run(() => this.feedly.search(query)));
    if (outcome.isOk) this.feedlyResults = { query, feeds: outcome.result };
  }

  /** The other results stay, so that several can be added. */
  @flow private *addFoundFeed(found: FoundFeed) {
    this.clearResult();
    this.chosenFeed = found;
    const outcome = yield* mobxFlow(this.feeds.addFeed(found.url));
    if (outcome.isOk) this.addedUrls.add(found.url);
  }

  @flow private *importFile(file: TextFile) {
    this.clearResult();
    const outcome = yield* mobxFlow(this.feeds.importOpml(file));
    if (!outcome.isOk) return;
    const addedCount = outcome.result;
    this.addedMessage = addedCount === 1 ? "Added 1 feed" : `Added ${addedCount} feeds`;
  }

  @action private changeSource(source: FeedSource): void {
    this.source = source;
    this.addressError = null;
    this.asyncStates.search.clearError();
    this.asyncStates.loadSmallWeb.clearError();
    this.showFirstFeeds();
  }

  @action private showFirstFeeds(): void {
    this.shownCount = RESULTS_PAGE_SIZE;
  }

  @action private clearResult(): void {
    this.addedMessage = null;
    this.chosenFeed = null;
    for (const operation of this.operations) operation.clearError();
  }

  @action private clearSearch(): void {
    this.feedlyResults = null;
    this.addressError = null;
    this.showFirstFeeds();
  }
}
