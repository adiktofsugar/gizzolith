import { inject, injectable } from "@needle-di/core";
import { flow, flowResult, observable, runInAction } from "mobx";
import { ContentCache } from "./ContentCache.ts";
import { Library, type Post, type UnpreparedPost } from "./Library.ts";
import { MainContent, type PostSource, type PreparationOptions } from "./MainContent.ts";
import { mobxFlow } from "./mobx-flow.ts";
import { describeError } from "./plain-text.ts";
import type { ContentSource, ContentState } from "./post-content.ts";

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
    this.waiting = [...added, ...alreadyWaiting];
    runInAction(() => {
      for (const post of added) if (!post.isReady) this.states.set(post.id, PENDING);
    });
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
    await this.run(post, options ?? {});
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
    await this.run(post, {});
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
      void this.run(next, { keepOnFailure: next.isReady });
    }
  }

  private run(post: PostSource, options: PreparationOptions): Promise<void> {
    this.waiting = this.waiting.filter((waiting) => waiting.id !== post.id);
    const finished = this.runToEnd(post, options);
    this.active.set(post.id, { site: findSite(post), finished });
    return finished;
  }

  private async runToEnd(post: PostSource, options: PreparationOptions): Promise<void> {
    try {
      await flowResult(this.process(post, options));
    } finally {
      this.active.delete(post.id);
      this.fill();
    }
    if (await this.contents.isOverLimit()) await this.contents.evict(await this.library.listDonePosts());
  }

  @flow private *process(post: PostSource, options: PreparationOptions) {
    // Content that can be read meanwhile shouldn't look like it's gone.
    const isShown = !options.keepOnFailure;
    if (isShown) this.states.set(post.id, PENDING);
    const preparing = this.mainContent.prepare(post, options, (stage) => {
      if (isShown) runInAction(() => this.states.set(post.id, { ...PENDING, status: stage }));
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
