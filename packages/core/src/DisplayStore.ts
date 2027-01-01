import { inject, injectable } from "@needle-di/core";
import { action, computed, flow, flowResult, observable, observableRef, when } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import type { ContentBody } from "./ContentCache.ts";
import { ContentQueue } from "./ContentQueue.ts";
import { ContentReader } from "./ContentReader.ts";
import { ImageAddresses } from "./ImageAddresses.ts";
import { Library, type PostDetails } from "./Library.ts";
import { type LoadedContent, MainContent } from "./MainContent.ts";
import { mobxFlow } from "./mobx-flow.ts";
import type { ContentSource, ContentState } from "./post-content.ts";
import { PostEditor } from "./PostEditor.ts";

const EMPTY_CONTENT: LoadedContent = { kind: "html", html: "", images: new Map(), hasMissingImages: false };
/** How far apart the furthest point and the place a post opens at have to be to offer a choice, out of 100. */
const LARGE_GAP = 10;

export class DisplayStore {
  @observableRef accessor post: PostDetails | null = null;
  /** Null until it's ready to read. Its HTML can be shown as it is. */
  @observableRef accessor content: ContentBody | null = null;
  /** The versions of the post that the reader can choose from. */
  @observableRef accessor sources: ContentSource[] = [];
  /** Whether the post was looked up, even if it doesn't exist. */
  @observable accessor isLoaded = false;
  readonly asyncStates = {
    open: new AsyncState(),
    changeContent: new AsyncState(),
    refreshPost: new AsyncState(),
    saveProgress: new AsyncState(),
    resetReadPercent: new AsyncState(),
  };

  /** The furthest reached since opening, from 0 to 1. */
  @observable private accessor readFraction = 0;
  /** Where the post is now, out of 100. Null until some has been read. */
  @observable accessor lastPercent: number | null = null;
  /** Where to keep the post until the reader scrolls, from 0 to 1. Null once they have, or if it's new to them. */
  @observable accessor returnFraction: number | null = null;
  private savedReadPercent = 0;
  private savedLastPercent: number | null = null;
  /** After a reset, what's in view without scrolling shouldn't count as read again. */
  private hasReset = false;
  private hasLeft = false;
  private isRecorded = false;
  /** Of the images in what's shown now. */
  private imageAddresses = new Map<string, string>();
  private opening: Promise<Outcome<void>> | null = null;

  constructor(
    private readonly library: Library,
    private readonly queue: ContentQueue,
    private readonly mainContent: MainContent,
    private readonly editor: PostEditor,
    private readonly reader: ContentReader,
    private readonly addresses: ImageAddresses,
  ) {}

  /** Opening again does nothing unless it failed, so React repeating an effect can't add to the reading history. */
  open(feedId: number, postId: number): Promise<Outcome<void>> {
    this.hasLeft = false;
    this.opening ??= this.startOpening(feedId, postId);
    return this.opening;
  }

  /** Content that arrives after this doesn't count as opened. */
  @action leave(): void {
    this.hasLeft = true;
    if (!this.content) return;
    this.clearContent();
    // React can repeat an effect without leaving the page, so opening has to work again.
    this.opening = null;
  }

  @computed get state(): ContentState | null {
    return this.post && this.queue.stateOf(this.post);
  }

  /** Picks up changes to whether the post is done. */
  refreshPost(): Promise<Outcome<void>> {
    return this.asyncStates.refreshPost.run(() => flowResult(this.reloadPost()));
  }

  useSource(source: ContentSource): Promise<Outcome<void>> {
    return this.replaceContent((post) => this.queue.useSource(post, source));
  }

  retry(): Promise<Outcome<void>> {
    return this.replaceContent((post) => this.queue.retry(post));
  }

  recalculate(): Promise<Outcome<void>> {
    return this.replaceContent((post) => this.queue.recalculate(post));
  }

  /** The furthest the post has been read, now or before, out of 100. */
  @computed get readPercent(): number {
    const readBefore = this.post?.readPercent ?? 0;
    return Math.max(readBefore, Math.round(100 * this.readFraction));
  }

  /** Set when the post opened well before the furthest point, until the reader scrolls. */
  @computed get skippablePercent(): number | null {
    if (!this.content || this.returnFraction === null) return null;
    const gap = this.readPercent - 100 * this.returnFraction;
    return gap >= LARGE_GAP ? this.readPercent : null;
  }

  /** Ignored while returning to a place, or the percentage could creep up each time the post is opened. */
  @action recordRead(fraction: number, isAtStart: boolean): void {
    if (this.returnFraction !== null) return;
    if (this.hasReset && isAtStart) return;
    this.hasReset = false;
    this.readFraction = Math.max(this.readFraction, fraction);
    this.lastPercent = 100 * fraction;
  }

  /** For when the reader scrolls, so the post is no longer kept in place. */
  @action stopReturning(): void {
    this.returnFraction = null;
  }

  @action skipToFurthest(): void {
    this.returnFraction = this.readPercent / 100;
    this.lastPercent = this.readPercent;
  }

  saveProgress(): Promise<Outcome<void>> {
    return this.asyncStates.saveProgress.run(() => this.saveChangedProgress());
  }

  resetReadPercent(): Promise<Outcome<void>> {
    return this.asyncStates.resetReadPercent.run(() => flowResult(this.startOver()));
  }

  private async saveChangedProgress(): Promise<void> {
    const { post, readPercent, lastPercent } = this;
    if (!post || lastPercent === null) return;
    const isSaved = readPercent <= this.savedReadPercent && lastPercent === this.savedLastPercent;
    // Saving during a reset would bring back what it clears.
    if (isSaved || this.asyncStates.resetReadPercent.isLoading) return;
    await this.editor.saveProgress(post.id, { furthestPercent: readPercent, lastPercent });
    this.savedReadPercent = readPercent;
    this.savedLastPercent = lastPercent;
  }

  private async startOpening(feedId: number, postId: number): Promise<Outcome<void>> {
    const outcome = await this.asyncStates.open.run(() => flowResult(this.load(feedId, postId)));
    if (!outcome.isOk) this.opening = null;
    return outcome;
  }

  private replaceContent(change: (post: PostDetails) => Promise<void>): Promise<Outcome<void>> {
    return this.asyncStates.changeContent.run(() => flowResult(this.changeAndShow(change)));
  }

  @flow private *reloadPost() {
    if (!this.post) return;
    this.post = yield* mobxFlow(this.library.findPost(this.post.feedId, this.post.id));
  }

  @flow private *startOver() {
    const { post } = this;
    if (!post) return;
    yield* mobxFlow(when(() => !this.asyncStates.saveProgress.isLoading));
    yield* mobxFlow(this.editor.resetReadPercent(post.id));
    this.hasReset = true;
    this.savedReadPercent = 0;
    this.savedLastPercent = null;
    this.readFraction = 0;
    this.lastPercent = null;
    this.returnFraction = null;
    this.post = { ...post, readPercent: null, lastPercent: null };
  }

  @flow private *load(feedId: number, postId: number) {
    const post = yield* mobxFlow(this.library.findPost(feedId, postId));
    this.isLoaded = true;
    if (!post) return;
    this.post = post;
    this.savedReadPercent = post.readPercent ?? 0;
    this.savedLastPercent = post.lastPercent;
    this.lastPercent = post.lastPercent;
    this.returnFraction = post.lastPercent === null ? null : post.lastPercent / 100;
    this.sources = yield* mobxFlow(this.mainContent.findSources(post));
    const isSettled = this.state?.status === "ready" || this.state?.status === "failed";
    if (!isSettled) yield* mobxFlow(this.queue.prepareNow(post));
    yield* this.showContent(post);
  }

  @flow private *changeAndShow(change: (post: PostDetails) => Promise<void>) {
    const { post } = this;
    if (!post) return;
    // The place was in the version shown until now. If none was, there's still a place to return to.
    if (this.content) this.returnFraction = null;
    this.clearContent();
    this.readFraction = 0;
    yield* mobxFlow(change(post));
    this.sources = yield* mobxFlow(this.mainContent.findSources(post));
    yield* this.showContent(post);
    // This also makes up for a failure to open the post.
    this.asyncStates.open.clearError();
  }

  /** Only runs as part of a flow. */
  private *showContent(post: PostDetails) {
    let content = yield* mobxFlow(this.loadContent(post));
    const wasRemoved = content === null && this.state?.status === "ready" && !this.isKnownEmpty;
    if (wasRemoved) {
      yield* mobxFlow(this.queue.prepareNow(post, {}));
      content = yield* mobxFlow(this.loadContent(post));
    }
    if (this.isKnownEmpty) content ??= EMPTY_CONTENT;
    if (!content || this.hasLeft) return;
    this.clearContent();
    this.content = this.finishContent(content);
    const source = this.state?.source;
    // Not waited for, since missing images load from the web. This is for the next time.
    if (source && content.kind === "html" && content.hasMissingImages) void this.queue.saveImages(post, source);
    if (this.isRecorded) return;
    this.isRecorded = true;
    yield* mobxFlow(this.library.recordOpened(post.id));
  }

  @action private clearContent(): void {
    this.content = null;
    this.addresses.release(this.imageAddresses);
    this.imageAddresses = new Map();
  }

  private finishContent(content: LoadedContent): ContentBody {
    if (content.kind === "pdf") return content;
    this.imageAddresses = this.addresses.create(content.images);
    return { kind: "html", html: this.reader.showSavedImages(content.html, this.imageAddresses) };
  }

  /** Whether the feed is all there is and it had no words, so preparing again would find nothing new. */
  private get isKnownEmpty(): boolean {
    const state = this.state;
    return state?.status === "ready" && state.source === "feed" && state.wordCount === 0;
  }

  private async loadContent(post: PostDetails): Promise<LoadedContent | null> {
    const source = this.state?.status === "ready" ? this.state.source : null;
    return source && this.mainContent.load(post, source);
  }
}

/** Each page needs its own store, whereas injected services are shared. */
@injectable()
export class DisplayStoreFactory {
  constructor(
    private readonly library = inject(Library),
    private readonly queue = inject(ContentQueue),
    private readonly mainContent = inject(MainContent),
    private readonly editor = inject(PostEditor),
    private readonly reader = inject(ContentReader),
    private readonly addresses = inject(ImageAddresses),
  ) {}

  create(): DisplayStore {
    return new DisplayStore(this.library, this.queue, this.mainContent, this.editor, this.reader, this.addresses);
  }
}
