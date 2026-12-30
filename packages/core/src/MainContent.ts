import { inject, injectable } from "@needle-di/core";
import { ArticleFetcher, SiteUnreachableError } from "./ArticleFetcher.ts";
import { type ContentBody, ContentCache } from "./ContentCache.ts";
import type { ContentKey } from "./ContentFiles.ts";
import { ContentReader } from "./ContentReader.ts";
import { Library } from "./Library.ts";
import { describeError } from "./plain-text.ts";
import type { ContentSource, PreparationStage, SavedContent } from "./post-content.ts";
import { findWords } from "./word-count.ts";

/** What it takes to find a post's content. */
export interface PostSource extends ContentKey {
  id: number;
  url: string | null;
}

export interface PreparationOptions {
  /** The version the reader asked for, from now on. Otherwise an earlier choice still counts. */
  choice?: ContentSource;
  /** Uses what was downloaded before, if it's still there. */
  reuseDownload?: boolean;
  /** Leaves earlier content in place if this fails. */
  keepOnFailure?: boolean;
}

interface Versions {
  feed: ContentBody;
  /** Null when there's nowhere to get it from, or no need to. */
  site: ContentBody | null;
}

const NO_ARTICLE = "There's no article on the site's page";

/**
 * Decides whether a post means what its feed contained or what it links to, and saves that. Everything else, such as
 * word counts, only sees the result.
 */
@injectable()
export class MainContent {
  constructor(
    private readonly library = inject(Library),
    private readonly contents = inject(ContentCache),
    private readonly fetcher = inject(ArticleFetcher),
    private readonly reader = inject(ContentReader),
  ) {}

  /** Failing to get the content is a result too, so this only throws when that can't be saved. */
  async prepare(
    post: PostSource,
    options: PreparationOptions,
    reportStage: (stage: PreparationStage) => void,
  ): Promise<SavedContent> {
    const choice = options.choice ?? (await this.library.findChosenSource(post.id));
    try {
      const feed = await this.readFeedVersion(post);
      const isSiteNeeded = post.url !== null && choice !== "feed";
      const site = isSiteNeeded ? await this.getSiteVersion(post, options, reportStage) : null;
      reportStage("preparing");
      return await this.save(post, { feed, site }, choice);
    } catch (error) {
      // A site that didn't answer may only mean this device is offline.
      const isWorthRetrying = error instanceof SiteUnreachableError;
      const failure = { problem: describeError(error), choice, isWorthRetrying };
      return this.library.saveContentFailure(post.id, failure, options.keepOnFailure ?? false);
    }
  }

  /** Returns null when it isn't saved, either because it was removed or because the feed had nothing. */
  async load(post: PostSource, source: ContentSource): Promise<ContentBody | null> {
    await this.contents.markUsed(post);
    if (source === "site") return this.contents.findSiteContent(post);
    const isSaved = (await this.contents.findFeedContent(post)) !== null;
    return isSaved ? this.readFeedVersion(post) : null;
  }

  /** Lists the versions worth offering. The site's counts until it's known to have nothing. */
  async findSources(post: PostSource): Promise<ContentSource[]> {
    const sources: ContentSource[] = [];
    const feed = await this.readFeedVersion(post);
    if (this.hasContent(feed)) sources.push("feed");
    const site = await this.contents.findSiteContent(post);
    const isSiteEmpty = site !== null && !this.hasContent(site);
    if (post.url !== null && !isSiteEmpty) sources.push("site");
    return sources;
  }

  /** Clears what was decided and downloaded, including the reader's own choice. */
  async forget(post: PostSource): Promise<void> {
    await this.library.forgetContent(post.id);
    await this.contents.deleteSiteContent(post);
  }

  private async save(post: PostSource, versions: Versions, choice: ContentSource | null): Promise<SavedContent> {
    const { feed, site } = versions;
    const source = choice ?? this.pickSource(versions);
    const body = source === "feed" ? feed : site;
    if (!body || (choice === "site" && !this.hasContent(body))) throw new Error(NO_ARTICLE);

    // Reading the text shows whether a PDF is usable, so nothing is saved before then.
    const text = await this.readText(body);
    if (site) await this.contents.saveSiteContent(post, site);
    await this.contents.saveText(post, text);
    const wordCount = findWords(text).length;
    return this.library.saveReadyContent(post.id, { source, wordCount, isChosen: choice !== null });
  }

  private pickSource({ feed, site }: Versions): ContentSource {
    if (!site || !this.hasContent(site)) return "feed";
    // What a feed embeds beside a link to a document is rarely the document itself.
    if (site.kind === "pdf" || feed.kind === "pdf" || !this.hasContent(feed)) return "site";
    // A comic is complete without text, and all its page adds is what surrounds it.
    const isOnlyPicture = this.countWords(feed.html) === 0;
    if (isOnlyPicture || this.reader.addsNothing(site.html, feed.html)) return "feed";
    // Pages can stop at a paywall, or have an article that's hard to pick out.
    const isSiteShorter = this.countWords(site.html) < this.countWords(feed.html);
    return isSiteShorter ? "feed" : "site";
  }

  private async readFeedVersion(post: PostSource): Promise<ContentBody> {
    const html = (await this.contents.findFeedContent(post)) ?? "";
    return { kind: "html", html: this.reader.cleanFeedContent(html, post.url ?? post.feedUrl) };
  }

  private async getSiteVersion(
    post: PostSource,
    options: PreparationOptions,
    reportStage: (stage: PreparationStage) => void,
  ): Promise<ContentBody | null> {
    const downloaded = options.reuseDownload ? await this.contents.findSiteContent(post) : null;
    if (downloaded || post.url === null) return downloaded;

    reportStage("downloading");
    const fetched = await this.fetcher.fetch(post.url);
    if (fetched.kind === "pdf") return fetched;
    return { kind: "html", html: this.reader.extractArticle(fetched.page, fetched.url) };
  }

  private hasContent(body: ContentBody): boolean {
    return body.kind === "pdf" || this.reader.hasContent(body.html);
  }

  private async readText(body: ContentBody): Promise<string> {
    return body.kind === "pdf" ? this.reader.pdfToText(body.contents) : this.reader.htmlToText(body.html);
  }

  private countWords(html: string): number {
    return findWords(this.reader.htmlToText(html)).length;
  }
}
