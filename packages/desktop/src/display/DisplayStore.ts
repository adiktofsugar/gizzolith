import { describeError, Library, PostBodyCache, type PostDetails } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { observable, observableRef, runInAction } from "mobx";
import { ArticleCleaner } from "./ArticleCleaner.ts";
import { type FetchedArticle, ArticleFetcher, isDocumentAddress } from "./ArticleFetcher.ts";

export type DisplayContent = { kind: "pdf"; contents: Uint8Array } | { kind: "html"; html: string };

/** Embedded content came with the feed, and remote content is fetched from the post's own page. */
export type DisplayMode = "embedded" | "remote";

export class DisplayStore {
  @observableRef accessor post: PostDetails | null = null;
  @observableRef accessor embedded: DisplayContent | null = null;
  @observableRef accessor remote: DisplayContent | null = null;
  @observable accessor mode: DisplayMode = "embedded";
  /** False once only one version is worth showing. */
  @observable accessor canSwitch = true;
  @observable accessor isLoaded = false;
  @observable accessor isFetching = false;
  /** Why the post's own page couldn't be fetched. */
  @observable accessor fetchProblem: string | null = null;

  private hasChosenMode = false;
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

  get content(): DisplayContent | null {
    return this.mode === "embedded" ? this.embedded : this.remote;
  }

  show(mode: DisplayMode): void {
    if (!this.canSwitch) return;
    this.hasChosenMode = true;
    runInAction(() => (this.mode = mode));
  }

  /**
   * Leaves an article's embedded content showing, since replacing it would interrupt whoever is reading it. A
   * document replaces it, because what a feed embeds beside a link to one is rarely the document itself.
   */
  async fetchRemote(timeoutMs?: number): Promise<void> {
    const url = this.post?.url;
    if (!url || this.isFetching) return;

    runInAction(() => (this.isFetching = true));
    try {
      const fetched = await this.fetcher.fetch(url, timeoutMs);
      runInAction(() => this.useFetched(fetched));
    } catch (error) {
      runInAction(() => (this.fetchProblem = describeError(error)));
    } finally {
      runInAction(() => (this.isFetching = false));
    }
  }

  private useFetched(fetched: FetchedArticle): void {
    const remote = this.toContent(fetched);
    this.fetchProblem = null;
    if (this.embedded && !this.hasMoreThanEmbedded(remote)) {
      this.canSwitch = false;
      this.mode = "embedded";
      return;
    }
    this.remote = remote;
    if (remote?.kind === "pdf" && !this.hasChosenMode) this.mode = "remote";
  }

  private toContent(fetched: FetchedArticle): DisplayContent | null {
    if (fetched.kind === "pdf") return fetched;
    const html = this.cleaner.extractArticle(fetched.page, fetched.url);
    return this.cleaner.hasContent(html) ? { kind: "html", html } : null;
  }

  private hasMoreThanEmbedded(remote: DisplayContent | null): boolean {
    if (!remote) return false;
    if (remote.kind !== "html" || this.embedded?.kind !== "html") return true;
    return !this.cleaner.addsNothing(remote.html, this.embedded.html);
  }

  private async load(feedId: number, postId: number): Promise<void> {
    try {
      const post = await this.library.findPost(feedId, postId);
      if (!post) return;
      const body = await this.bodies.find(post.feedUrl, post.guid);
      const html = this.cleaner.cleanFeedContent(body ?? "", post.url ?? post.feedUrl);
      const hasEmbedded = this.cleaner.hasContent(html);
      runInAction(() => {
        this.post = post;
        if (hasEmbedded) this.embedded = { kind: "html", html };
        const isDocument = post.url !== null && isDocumentAddress(post.url);
        if (!hasEmbedded || isDocument) this.mode = "remote";
        this.canSwitch = hasEmbedded && post.url !== null;
      });
      const fetching = this.fetchRemote();
      runInAction(() => (this.isLoaded = true));
      await Promise.all([this.library.recordOpened(postId), fetching]);
    } finally {
      runInAction(() => (this.isLoaded = true));
    }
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
