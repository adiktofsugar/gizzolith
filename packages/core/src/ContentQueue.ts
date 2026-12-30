import { inject, injectable } from "@needle-di/core";
import { action, flow, flowResult, observable } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { ContentCache } from "./ContentCache.ts";
import { Library, type Post, type UnpreparedPost } from "./Library.ts";
import { MainContent, type PostSource, type PreparationOptions } from "./MainContent.ts";
import { mobxFlow } from "./mobx-flow.ts";
import { describeError } from "./plain-text.ts";
import type { ContentSource, ContentState, PreparationStage } from "./post-content.ts";

const CONCURRENT_POSTS = 4;

const PENDING: ContentState = { status: "pending", source: null, wordCount: null, problem: null };

interface ActivePost {
  site: string | null;
  finished: Promise<void>;
}

function findSite({ url }: PostSource): string | null {
  return url === null ? null : new URL(url).host;
}

/** Prepares the main content of posts in the background, a few at a time, and knows how far each one is. */
@injectable()
export class ContentQueue {
  /** Goes up whenever a post is ready or has failed. */
  @observable accessor finishedCount = 0;
  readonly asyncStates = { freeSpace: new AsyncState() };

  /** Only posts that changed since the app started. The rest are as the library has them. */
  private readonly states = observable.map<number, ContentState>(undefined, { deep: false });
  private waiting: UnpreparedPost[] = [];
  private readonly active = new Map<number, ActivePost>();

  constructor(
    private readonly library = inject(Library),
    private readonly mainContent = inject(MainContent),
    private readonly contents = inject(ContentCache),
  ) {}

  stateOf(post: Pick<Post, "id" | "content">): ContentState {
    return this.states.get(post.id) ?? post.content ?? PENDING;
  }

  /** Queues what isn't prepared yet, newest first, and doesn't wait for it. */
  async start({ retryFailed }: { retryFailed: boolean }): Promise<void> {
    const unprepared = await this.library.listUnprepared(retryFailed);
    const added = unprepared.filter((post) => !this.active.has(post.id));
    const addedIds = new Set(added.map((post) => post.id));
    const alreadyWaiting = this.waiting.filter((post) => !addedIds.has(post.id));
    const waiting = [...added, ...alreadyWaiting];
    // Those that only lack images can be read already.
    const withoutContent = waiting.filter((post) => post.imageSource === null);
    const withoutImages = waiting.filter((post) => post.imageSource !== null);
    this.waiting = [...withoutContent, ...withoutImages];
    this.markPending(added.filter((post) => !post.isReady));
    this.fill();
  }

  /** Moves posts that are in view ahead of the rest. */
  moveToFront(posts: Pick<Post, "id">[]): void {
    const ids = new Set(posts.map((post) => post.id));
    const first = this.waiting.filter((post) => ids.has(post.id));
    const rest = this.waiting.filter((post) => !ids.has(post.id));
    this.waiting = [...first, ...rest];
  }

  /** Starts straight away, however much else is going on, and waits until it's ready or has failed. */
  async prepareNow(post: PostSource, options?: PreparationOptions): Promise<void> {
    const alreadyActive = this.active.get(post.id);
    if (alreadyActive) {
      await alreadyActive.finished;
      if (!options) return;
    }
    await this.prepareForReader(post, options ?? {});
  }

  /** Downloads images that are missing from content that's already shown. They load from the web meanwhile. */
  async saveImages(post: PostSource, source: ContentSource): Promise<void> {
    const alreadyActive = this.active.get(post.id);
    if (alreadyActive) await alreadyActive.finished;
    else await this.run(post, () => flowResult(this.processImages(post, source)));
  }

  async retry(post: Pick<Post, "id" | "feedId">): Promise<void> {
    const details = await this.library.findPost(post.feedId, post.id);
    if (details) await this.prepareNow(details);
  }

  async useSource(post: PostSource, source: ContentSource): Promise<void> {
    await this.prepareNow(post, { choice: source, reuseDownload: true });
  }

  /** Decides again from scratch. */
  async recalculate(post: PostSource): Promise<void> {
    await this.active.get(post.id)?.finished;
    await this.mainContent.forget(post);
    await this.prepareForReader(post, {});
  }

  /** Keeps the cache within its limits. A failure says nothing about the posts being prepared, so it's kept apart. */
  freeSpace(): Promise<Outcome<void>> {
    return this.asyncStates.freeSpace.run(async () => {
      const isOverLimit = await this.contents.isOverLimit();
      if (!isOverLimit) return;
      const donePosts = await this.library.listDonePosts();
      await this.contents.evict(donePosts);
    });
  }

  @action private markPending(posts: UnpreparedPost[]): void {
    for (const post of posts) this.states.set(post.id, PENDING);
  }

  @action private saveStage(postId: number, stage: PreparationStage): void {
    this.states.set(postId, { ...PENDING, status: stage });
  }

  private fill(): void {
    while (this.active.size < CONCURRENT_POSTS) {
      const busySites = new Set([...this.active.values()].map(({ site }) => site));
      const next = this.waiting.find((post) => {
        const site = findSite(post);
        // Several requests at once could look like an attack to a small site.
        return site === null || !busySites.has(site);
      });
      if (!next) return;
      if (next.imageSource) void this.saveImages(next, next.imageSource);
      else void this.run(next, () => flowResult(this.process(next, { keepOnFailure: next.isReady })));
    }
  }

  private prepareForReader(post: PostSource, options: PreparationOptions): Promise<void> {
    return this.run(post, async () => {
      await flowResult(this.process(post, options));
      // Otherwise an old post could be removed to save space before it's even shown.
      await this.contents.markUsed(post);
    });
  }

  private run(post: PostSource, work: () => Promise<void>): Promise<void> {
    this.waiting = this.waiting.filter((waiting) => waiting.id !== post.id);
    const finished = this.runToEnd(post, work);
    this.active.set(post.id, { site: findSite(post), finished });
    return finished;
  }

  private async runToEnd(post: PostSource, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } finally {
      this.active.delete(post.id);
      this.fill();
    }
    await this.freeSpace();
  }

  @flow private *processImages(post: PostSource, source: ContentSource) {
    try {
      yield* mobxFlow(this.mainContent.saveImages(post, source));
    } catch {
      // The post can still be read, and this is tried again after the next refresh or when it's opened.
    }
    this.finishedCount += 1;
  }

  @flow private *process(post: PostSource, options: PreparationOptions) {
    // Content that can be read meanwhile shouldn't look like it's gone.
    const isShown = !options.keepOnFailure;
    if (isShown) this.states.set(post.id, PENDING);
    const preparing = this.mainContent.prepare(post, options, (stage) => {
      if (isShown) this.saveStage(post.id, stage);
    });
    try {
      const content = yield* mobxFlow(preparing);
      this.states.set(post.id, content);
    } catch (error) {
      if (isShown) this.states.set(post.id, { ...PENDING, status: "failed", problem: describeError(error) });
    }
    this.finishedCount += 1;
  }
}
