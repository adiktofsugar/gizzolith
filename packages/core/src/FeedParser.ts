import { injectable } from "@needle-di/core";
import { escapeText } from "entities";
import { parseFeed } from "feedsmith";
import { decodeEntities, htmlToText } from "./plain-text.ts";
import { resolveWebUrl } from "./web-address.ts";

export interface ParsedPost {
  guid: string;
  url: string | null;
  title: string;
  author: string | null;
  publishedAt: number | null;
  html: string | null;
}

export interface ParsedFeed {
  title: string | null;
  description: string | null;
  siteUrl: string | null;
  posts: ParsedPost[];
}

interface RawPost {
  guid?: string;
  link?: string;
  title?: string;
  author?: string;
  date?: string;
  html?: string;
}

interface RawFeed {
  title?: string;
  /** Can be HTML. */
  description?: string;
  link?: string;
  posts: RawPost[];
}

interface AtomText {
  value?: string;
  type?: string;
}

interface AtomLink {
  href?: string;
  rel?: string;
}

const UNTITLED_EXCERPT_LENGTH = 80;

type FeedsmithResult = ReturnType<typeof parseFeed<string>>;
type FeedOf<Format extends FeedsmithResult["format"]> = Extract<FeedsmithResult, { format: Format }>["feed"];

/** Reads RSS, RDF, Atom and JSON feeds into one shape. */
@injectable()
export class FeedParser {
  /** Throws if the text isn't a feed. */
  parse(text: string, feedUrl: string): ParsedFeed {
    const raw = this.readRawFeed(text);
    const posts = raw.posts.map((post) => this.normalizePost(post, feedUrl)).filter((post) => post !== null);
    return {
      title: raw.title || null,
      description: htmlToText(raw.description ?? "") || null,
      siteUrl: resolveWebUrl(raw.link, feedUrl),
      posts,
    };
  }

  private readRawFeed(text: string): RawFeed {
    const result = parseFeed(text);
    switch (result.format) {
      case "rss":
        return this.readRss(result.feed);
      case "rdf":
        return this.readRdf(result.feed);
      case "atom":
        return this.readAtom(result.feed);
      case "json":
        return this.readJson(result.feed);
    }
  }

  private readRss(feed: FeedOf<"rss">): RawFeed {
    const posts = (feed.items ?? []).map((item): RawPost => {
      const guidIsLink = item.guid?.isPermaLink !== false;
      const permalink = guidIsLink ? item.guid?.value : undefined;
      const itemAuthor = item.authors?.[0];
      const itemAuthorName = typeof itemAuthor === "string" ? itemAuthor : itemAuthor?.name;
      return {
        guid: item.guid?.value,
        link: item.link ?? permalink,
        title: item.title && decodeEntities(item.title),
        author: item.dc?.creators?.[0] ?? itemAuthorName,
        date: item.pubDate ?? item.dc?.dates?.[0],
        html: item.content?.encoded ?? item.description,
      };
    });
    const title = feed.title && decodeEntities(feed.title);
    return { title, description: feed.description, link: feed.link, posts };
  }

  private readRdf(feed: FeedOf<"rdf">): RawFeed {
    const posts = (feed.items ?? []).map((item): RawPost => ({
      guid: item.rdf?.about,
      link: item.link,
      title: item.title && decodeEntities(item.title),
      author: item.dc?.creators?.[0],
      date: item.dc?.dates?.[0],
      html: item.content?.encoded ?? item.description,
    }));
    const title = feed.title && decodeEntities(feed.title);
    return { title, description: feed.description, link: feed.link, posts };
  }

  private readAtom(feed: FeedOf<"atom">): RawFeed {
    const feedAuthor = feed.authors?.[0]?.name;
    const posts = (feed.entries ?? []).map((entry): RawPost => ({
      guid: entry.id,
      link: this.findAtomLink(entry.links),
      title: this.readAtomText(entry.title),
      author: entry.authors?.[0]?.name ?? feedAuthor,
      date: entry.published ?? entry.updated,
      html: entry.content?.value ?? entry.summary?.value,
    }));
    return {
      title: this.readAtomText(feed.title),
      description: escapeText(this.readAtomText(feed.subtitle) ?? ""),
      link: this.findAtomLink(feed.links),
      posts,
    };
  }

  private readAtomText(text: AtomText | undefined): string | undefined {
    if (!text?.value) return undefined;
    const isMarkup = text.type === "html" || text.type === "xhtml";
    return isMarkup ? htmlToText(text.value) : decodeEntities(text.value);
  }

  private findAtomLink(links: AtomLink[] | undefined): string | undefined {
    const pageLink = links?.find((link) => !link.rel || link.rel === "alternate");
    return pageLink?.href;
  }

  private readJson(feed: FeedOf<"json">): RawFeed {
    const feedAuthor = feed.authors?.[0]?.name;
    const posts = (feed.items ?? []).map((item): RawPost => ({
      guid: item.id,
      link: item.url ?? item.external_url,
      title: item.title,
      author: item.authors?.[0]?.name ?? feedAuthor,
      date: item.date_published ?? item.date_modified,
      html: item.content_html ?? (item.content_text && escapeText(item.content_text)),
    }));
    const description = feed.description && escapeText(feed.description);
    return { title: feed.title, description, link: feed.home_page_url, posts };
  }

  private normalizePost(raw: RawPost, feedUrl: string): ParsedPost | null {
    const url = resolveWebUrl(raw.link, feedUrl);
    const title = raw.title || this.makeExcerpt(raw.html) || url;
    if (!title) return null;

    const guid = raw.guid || url || `${title} ${raw.date ?? ""}`;
    return {
      guid,
      url,
      title,
      author: raw.author || null,
      publishedAt: this.parseDate(raw.date),
      html: raw.html || null,
    };
  }

  private makeExcerpt(html: string | undefined): string {
    const text = htmlToText(html ?? "");
    if (text.length <= UNTITLED_EXCERPT_LENGTH) return text;
    return `${text.slice(0, UNTITLED_EXCERPT_LENGTH).trimEnd()}...`;
  }

  private parseDate(date: string | undefined): number | null {
    if (!date) return null;
    const timestamp = Date.parse(date);
    return Number.isNaN(timestamp) ? null : timestamp;
  }
}
