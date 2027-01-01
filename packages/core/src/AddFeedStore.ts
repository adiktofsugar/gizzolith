import { inject, injectable } from "@needle-di/core";
import { action, computed, flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { FeedNotFoundError } from "./FeedFetcher.ts";
import { FeedSearch, type FeedSource, type FoundFeed } from "./FeedSearch.ts";
import { FeedStore, type TextFile } from "./FeedStore.ts";
import type { Feed } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";
import { SharedText } from "./SharedText.ts";
import { findWebAddress, hasWebScheme, looksLikeWebAddress } from "./web-address.ts";

export interface SearchResults {
  query: string;
  feeds: FoundFeed[];
}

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
  @observableRef accessor searchResults: SearchResults | null = null;
  /** Why what looked like an address was searched for instead. */
  @observableRef accessor addressError: unknown = null;
  /** The search result that's being added, or that was last. Null when the latest work was something else. */
  @observableRef accessor chosenFeed: FoundFeed | null = null;
  readonly asyncStates = { search: new AsyncState(), receiveShared: new AsyncState() };

  /** What was last searched for, even if that failed. */
  private searchedQuery: string | null = null;
  /** Results that were added. Their feeds can end up with other addresses, because of redirects. */
  private readonly addedUrls = observable.set<string>();

  constructor(
    private readonly feeds = inject(FeedStore),
    private readonly sharedText = inject(SharedText),
    private readonly feedSearch = inject(FeedSearch),
  ) {}

  @computed get isWorking(): boolean {
    return this.operations.some((operation) => operation.isLoading);
  }

  @computed get error(): unknown {
    const failed = this.operations.find((operation) => operation.error !== null);
    return failed?.error ?? null;
  }

  @computed get looksLikeAddress(): boolean {
    return looksLikeWebAddress(this.address);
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
  }

  @action setAddress(address: string): void {
    this.address = address;
  }

  /** Repeats the latest search there, so that the sources can be compared. */
  async setSource(source: FeedSource): Promise<void> {
    if (source === this.source) return;
    this.changeSource(source);
    if (this.searchedQuery !== null) await flowResult(this.searchFeeds(this.searchedQuery));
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

  @flow private *addOrSearch() {
    const input = this.address.trim();
    if (!input) return;
    if (!looksLikeWebAddress(input)) {
      yield* mobxFlow(flowResult(this.searchFeeds(input)));
      return;
    }

    const outcome = yield* mobxFlow(this.add());
    const isMissing = !outcome.isOk && outcome.error instanceof FeedNotFoundError;
    // A full address can't be a name or topic, and it may be private.
    if (!isMissing || hasWebScheme(input)) return;
    yield* mobxFlow(flowResult(this.searchFeeds(input)));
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

  @flow private *searchFeeds(query: string) {
    this.clearResult();
    this.clearSearch();
    this.searchedQuery = query;
    const { source } = this;
    const outcome = yield* mobxFlow(this.asyncStates.search.run(() => this.feedSearch.search(query, source)));
    if (outcome.isOk) this.searchResults = { query, feeds: outcome.result };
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
  }

  @action private clearResult(): void {
    this.addedMessage = null;
    this.chosenFeed = null;
    for (const operation of this.operations) operation.clearError();
  }

  @action private clearSearch(): void {
    this.searchResults = null;
    this.searchedQuery = null;
    this.addressError = null;
    this.addedUrls.clear();
  }
}
