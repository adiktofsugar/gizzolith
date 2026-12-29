import { describeError, Library, PostBodyCache, type PostDetails } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { observable, observableRef, runInAction } from "mobx";
import { ArticleCleaner } from "./ArticleCleaner.ts";
import { type FetchedArticle, ArticleFetcher } from "./ArticleFetcher.ts";

export type DisplayContent = { kind: "pdf"; contents: Uint8Array } | { kind: "html"; html: string };

const STUB_TEXT_LENGTH = 400;

function looksLikePdf(url: string): boolean {
  const { pathname } = new URL(url);
  return /\.pdf$/i.test(pathname) || pathname.startsWith("/pdf/");
}

export class DisplayStore {
  @observableRef accessor post: PostDetails | null = null;
  @observableRef accessor content: DisplayContent | null = null;
  @observable accessor isLoaded = false;
  /** Why the post's own page couldn't be used. */
  @observable accessor fetchProblem: string | null = null;
  @observable accessor hasFetchedPage = false;

  private opening: Promise<void> | null = null;

  constructor(
    private readonly library: Library,
    private readonly bodies: PostBodyCache,
    private readonly fetcher: ArticleFetcher,
    private readonly cleaner: ArticleCleaner,
  ) {}

  /** Opening again does nothing, so React repeating an effect can't add to the reading history. */
  open(feedId: number, postId: number): Promise<void> {
    this.opening ??= this.load(feedId, postId);
    return this.opening;
  }

  async loadFullArticle(timeoutMs?: number): Promise<void> {
    const post = this.post;
    if (!post?.url) return;

    let fetched: FetchedArticle;
    try {
      fetched = await this.fetcher.fetch(post.url, timeoutMs);
    } catch (error) {
      runInAction(() => (this.fetchProblem = describeError(error)));
      return;
    }
    runInAction(() => {
      this.hasFetchedPage = true;
      this.fetchProblem = null;
      if (fetched.kind === "pdf") {
        this.content = fetched;
        return;
      }
      const html = this.cleaner.extractArticle(fetched.page, fetched.url);
      if (html && this.isLongerThanShown(html)) this.content = { kind: "html", html };
      else this.fetchProblem = "The page had nothing more to show";
    });
  }

  private async load(feedId: number, postId: number): Promise<void> {
    try {
      const post = await this.library.findPost(feedId, postId);
      if (!post) return;
      const body = await this.bodies.find(post.feedUrl, post.guid);
      const html = body && this.cleaner.cleanFeedContent(body, post.url ?? post.feedUrl);
      runInAction(() => {
        this.post = post;
        if (html) this.content = { kind: "html", html };
      });
      const needsPage = !html || this.isStub(html) || (post.url !== null && looksLikePdf(post.url));
      const fetching = needsPage ? this.loadFullArticle() : undefined;
      await Promise.all([this.library.recordOpened(postId), fetching]);
    } finally {
      runInAction(() => (this.isLoaded = true));
    }
  }

  private isStub(html: string): boolean {
    return this.cleaner.textLength(html) < STUB_TEXT_LENGTH && !this.cleaner.hasMedia(html);
  }

  private isLongerThanShown(html: string): boolean {
    if (this.content?.kind !== "html") return true;
    return this.cleaner.textLength(html) > this.cleaner.textLength(this.content.html);
  }
}

/** Each page needs its own store, whereas injected services are shared. */
@injectable()
export class DisplayStoreFactory {
  constructor(
    private readonly library = inject(Library),
    private readonly bodies = inject(PostBodyCache),
    private readonly fetcher = inject(ArticleFetcher),
    private readonly cleaner = inject(ArticleCleaner),
  ) {}

  create(): DisplayStore {
    return new DisplayStore(this.library, this.bodies, this.fetcher, this.cleaner);
  }
}
