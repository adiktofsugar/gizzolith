import { inject, injectable } from "@needle-di/core";
import { action, computed, flow, flowResult, observable } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { FeedStore, type TextFile } from "./FeedStore.ts";
import { mobxFlow } from "./mobx-flow.ts";
import { SharedText } from "./SharedText.ts";
import { findWebAddress } from "./web-address.ts";

/** The dialog for adding feeds. It's shared because a link from another app can open it on any page. */
@injectable()
export class AddFeedStore {
  @observable accessor isOpen = false;
  @observable accessor address = "";
  /** What the latest success added. */
  @observable accessor addedMessage: string | null = null;
  readonly asyncStates = { receiveShared: new AsyncState() };

  constructor(
    private readonly feeds = inject(FeedStore),
    private readonly sharedText = inject(SharedText),
  ) {}

  @computed get isWorking(): boolean {
    return this.operations.some((operation) => operation.isLoading);
  }

  @computed get error(): unknown {
    const failed = this.operations.find((operation) => operation.error !== null);
    return failed?.error ?? null;
  }

  @action open(): void {
    this.isOpen = true;
  }

  /** The result is cleared here rather than on opening, so one that arrives while it's closed is there next time. */
  @action close(): void {
    this.isOpen = false;
    this.clearResult();
  }

  @action setAddress(address: string): void {
    this.address = address;
  }

  add(): Promise<void> {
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
    return [addFeed, importOpml, this.asyncStates.receiveShared];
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
      // Without a link it could still be a bare domain, and if it isn't, adding it says so.
      this.setAddress(findWebAddress(text) ?? text.trim());
      await this.add();
    }
  }

  @flow private *addAddress() {
    const { address } = this;
    this.clearResult();
    const outcome = yield* mobxFlow(this.feeds.addFeed(address));
    if (!outcome.isOk) return;
    // Another address may have been typed or shared in the meantime.
    if (this.address === address) this.address = "";
    this.addedMessage = `Added ${outcome.result.title}`;
  }

  @flow private *importFile(file: TextFile) {
    this.clearResult();
    const outcome = yield* mobxFlow(this.feeds.importOpml(file));
    if (!outcome.isOk) return;
    const addedCount = outcome.result;
    this.addedMessage = addedCount === 1 ? "Added 1 feed" : `Added ${addedCount} feeds`;
  }

  @action private clearResult(): void {
    this.addedMessage = null;
    for (const operation of this.operations) operation.clearError();
  }
}
