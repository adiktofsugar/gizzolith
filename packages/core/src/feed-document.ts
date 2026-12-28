import { escapeText } from "entities";
import { parseFeed } from "feedsmith";
import { decodeEntities, htmlToText } from "./html-text.ts";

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
  link?: string;
  posts: RawPost[];
}

const UNTITLED_EXCERPT_LENGTH = 80;

type FeedsmithResult = ReturnType<typeof parseFeed<string>>;
type FeedOf<Format extends FeedsmithResult["format"]> = Extract<FeedsmithResult, { format: Format }>["feed"];

function resolveWebUrl(link: string | undefined, baseUrl: string): string | null {
  if (!link) return null;
  try {
    const url = new URL(link.trim(), baseUrl);
    const isWebUrl = url.protocol === "http:" || url.protocol === "https:";
    return isWebUrl ? url.href : null;
  } catch {
    return null;
  }
}

function parseDate(date: string | undefined): number | null {
  if (!date) return null;
  const timestamp = Date.parse(date);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function readRss(feed: FeedOf<"rss">): RawFeed {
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
  return { title: feed.title && decodeEntities(feed.title), link: feed.link, posts };
}

function readRdf(feed: FeedOf<"rdf">): RawFeed {
  const posts = (feed.items ?? []).map((item): RawPost => ({
    guid: item.rdf?.about,
    link: item.link,
    title: item.title && decodeEntities(item.title),
    author: item.dc?.creators?.[0],
    date: item.dc?.dates?.[0],
    html: item.content?.encoded ?? item.description,
  }));
  return { title: feed.title && decodeEntities(feed.title), link: feed.link, posts };
}

interface AtomText {
  value?: string;
  type?: string;
}

function readAtomText(text: AtomText | undefined): string | undefined {
  if (!text?.value) return undefined;
  const isMarkup = text.type === "html" || text.type === "xhtml";
  return isMarkup ? htmlToText(text.value) : decodeEntities(text.value);
}

function findAtomLink(links: { href?: string; rel?: string }[] | undefined): string | undefined {
  const pageLink = links?.find((link) => !link.rel || link.rel === "alternate");
  return pageLink?.href;
}

function readAtom(feed: FeedOf<"atom">): RawFeed {
  const feedAuthor = feed.authors?.[0]?.name;
  const posts = (feed.entries ?? []).map((entry): RawPost => ({
    guid: entry.id,
    link: findAtomLink(entry.links),
    title: readAtomText(entry.title),
    author: entry.authors?.[0]?.name ?? feedAuthor,
    date: entry.published ?? entry.updated,
    html: entry.content?.value ?? entry.summary?.value,
  }));
  return { title: readAtomText(feed.title), link: findAtomLink(feed.links), posts };
}

function readJson(feed: FeedOf<"json">): RawFeed {
  const feedAuthor = feed.authors?.[0]?.name;
  const posts = (feed.items ?? []).map((item): RawPost => ({
    guid: item.id,
    link: item.url ?? item.external_url,
    title: item.title,
    author: item.authors?.[0]?.name ?? feedAuthor,
    date: item.date_published ?? item.date_modified,
    html: item.content_html ?? (item.content_text && escapeText(item.content_text)),
  }));
  return { title: feed.title, link: feed.home_page_url, posts };
}

function readRawFeed(text: string): RawFeed {
  const result = parseFeed(text);
  switch (result.format) {
    case "rss":
      return readRss(result.feed);
    case "rdf":
      return readRdf(result.feed);
    case "atom":
      return readAtom(result.feed);
    case "json":
      return readJson(result.feed);
  }
}

function makeExcerpt(html: string | undefined): string {
  const text = htmlToText(html ?? "");
  if (text.length <= UNTITLED_EXCERPT_LENGTH) return text;
  return `${text.slice(0, UNTITLED_EXCERPT_LENGTH).trimEnd()}...`;
}

function normalizePost(raw: RawPost, feedUrl: string): ParsedPost | null {
  const url = resolveWebUrl(raw.link, feedUrl);
  const title = raw.title || makeExcerpt(raw.html) || url;
  if (!title) return null;

  const guid = raw.guid || url || `${title} ${raw.date ?? ""}`;
  return {
    guid,
    url,
    title,
    author: raw.author || null,
    publishedAt: parseDate(raw.date),
    html: raw.html || null,
  };
}

/** Throws if the text isn't a feed. */
export function parseFeedDocument(text: string, feedUrl: string): ParsedFeed {
  const raw = readRawFeed(text);
  const posts = raw.posts.map((post) => normalizePost(post, feedUrl)).filter((post) => post !== null);
  return {
    title: raw.title || null,
    siteUrl: resolveWebUrl(raw.link, feedUrl),
    posts,
  };
}
