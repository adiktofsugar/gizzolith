import { findWords } from "@feed-reader/core";
import { injectable } from "@needle-di/core";
import Defuddle, { type DefuddleOptions } from "defuddle";
import DOMPurify, { type Config } from "dompurify";

const LINK_ATTRIBUTES = [
  ["a", "href"],
  ["img", "src"],
  ["audio", "src"],
  ["video", "src"],
  ["video", "poster"],
  ["source", "src"],
] as const;

const SANITIZER_OPTIONS: Config = {
  USE_PROFILES: { html: true, svg: true, mathMl: true },
  FORBID_TAGS: ["style", "form", "input", "textarea", "select"],
  FORBID_ATTR: ["style", "class", "srcset", "sizes"],
  ALLOW_DATA_ATTR: false,
  ADD_ATTR: ["referrerpolicy"],
};

// The sanitizer's own rule, plus the addresses of saved images.
const SHOWN_ADDRESSES =
  /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.:-]|$))/i;

const IMAGE_ATTRIBUTES = [
  ["img", "src"],
  ["video", "poster"],
] as const;

interface ArticleImage {
  element: Element;
  attribute: string;
  url: string;
}

function parse(html: string): Document {
  // Unlike innerHTML on the page itself, a parsed document never loads images or runs handlers.
  return new DOMParser().parseFromString(html, "text/html");
}

function resolve(address: string, baseUrl: string): string | null {
  try {
    return new URL(address, baseUrl).href;
  } catch {
    return null;
  }
}

// Defuddle drops most attributes, but keeps this one, which means nothing on a heading.
const HEADING_KEY = "data-lang";

const FEED_CONTENT_ID = "feed-content";

const SHARED_OPTIONS: DefuddleOptions = {
  // Without this it drops the ids that in-page links lead to, and flattens the layout to suit Markdown.
  debug: true,
  useAsync: false,
};

// Feeds have no menus or ads, so anything removed would be part of the post.
const FEED_OPTIONS: DefuddleOptions = {
  ...SHARED_OPTIONS,
  contentSelector: `#${FEED_CONTENT_ID}`,
  removeExactSelectors: false,
  removePartialSelectors: false,
  removeHiddenElements: false,
  removeLowScoring: false,
  removeSmallImages: false,
  removeContentPatterns: false,
};

// Pages add bits like bylines and captions around the same article.
const MAX_NEW_WORD_SHARE = 0.02;

const SEPARATE_ELEMENTS =
  "address, article, aside, blockquote, br, dd, div, dt, figcaption, figure, h1, h2, h3, h4, h5, h6, hr, li, p, pre, " +
  "section, table, td, th, tr";

function readText(html: string): string {
  const { body } = parse(html);
  // The text of neighboring blocks would otherwise run together, joining the words on either side.
  for (const element of body.querySelectorAll(SEPARATE_ELEMENTS)) {
    element.before("\n");
    element.after("\n");
  }
  return body.textContent.replace(/[^\S\n]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

/** Services that resize images, like Substack's, put the original's whole address in the last part of theirs. */
function findFileName(url: string): string | null {
  const { pathname } = new URL(url);
  return pathname.split("/").at(-1) || null;
}

function hasMedia(element: Element): boolean {
  return element.querySelector("img, video, audio, svg") !== null;
}

/** Turns HTML from a feed or a web page into plain article markup that's safe to show. */
@injectable()
export class ArticleCleaner {
  cleanFeedContent(html: string, baseUrl: string): string {
    const document = parse(html);
    const content = document.createElement("article");
    content.id = FEED_CONTENT_ID;
    content.append(...document.body.childNodes);
    document.body.append(content);
    // Lacking a title, Defuddle would take the first heading for it, and then remove that as a repeat.
    document.title = FEED_CONTENT_ID;
    return this.clean(document, baseUrl, FEED_OPTIONS);
  }

  /** Picks the article out of a whole web page. Empty if there isn't one. */
  extractArticle(html: string, pageUrl: string): string {
    // The address lets Defuddle apply its rules for particular sites.
    return this.clean(parse(html), pageUrl, { ...SHARED_OPTIONS, url: pageUrl });
  }

  /** The web addresses of images in cleaned HTML, including the still images of videos. */
  listImages(html: string): string[] {
    const urls = this.findImages(parse(html)).map(({ url }) => url);
    return [...new Set(urls)];
  }

  /**
   * Finishes cleaned HTML for showing: images in `addresses` load from there instead of from the web, and nothing else
   * contacts a site until it's played.
   */
  showSavedImages(html: string, addresses: Map<string, string>): string {
    const article = parse(html);
    this.holdMedia(article);
    this.removeHiddenLoads(article);
    for (const image of this.findImages(article)) {
      const address = addresses.get(image.url);
      if (!address) continue;
      image.element.setAttribute(image.attribute, address);
      this.linkToSaved(image, address);
    }
    // Last, since turning a changed document back into text can undo earlier sanitizing.
    return DOMPurify.sanitize(article.body.innerHTML, { ...SANITIZER_OPTIONS, ALLOWED_URI_REGEXP: SHOWN_ADDRESSES });
  }

  hasContent(html: string): boolean {
    return findWords(readText(html)).length > 0 || hasMedia(parse(html).body);
  }

  /** Keeps each block of text on its own line. */
  toText(html: string): string {
    return readText(html);
  }

  /** Whether someone who has read `shown` would find nothing new in `candidate`. */
  addsNothing(candidate: string, shown: string): boolean {
    if (hasMedia(parse(candidate).body) && !hasMedia(parse(shown).body)) return false;

    const unmatched = new Map<string, number>();
    for (const word of findWords(readText(shown))) unmatched.set(word, (unmatched.get(word) ?? 0) + 1);

    const candidateWords = findWords(readText(candidate));
    let newWords = 0;
    for (const word of candidateWords) {
      const available = unmatched.get(word) ?? 0;
      if (available > 0) unmatched.set(word, available - 1);
      else newWords += 1;
    }
    return newWords <= candidateWords.length * MAX_NEW_WORD_SHARE;
  }

  private clean(document: Document, address: string, options: DefuddleOptions): string {
    const baseUrl = this.setBase(document, address);
    this.resolveAddresses(document, baseUrl, address);
    const headings = this.labelHeadings(document);
    const { content } = new Defuddle(document, options).parse();

    const article = parse(content);
    this.restoreHeadings(article, headings);
    this.removeControls(article);
    this.replaceEmbeds(article, baseUrl);
    this.prepareImages(article);
    return DOMPurify.sanitize(article.body.innerHTML, SANITIZER_OPTIONS);
  }

  /** A parsed document otherwise resolves links against this app's own address. */
  private setBase(document: Document, address: string): string {
    const existingBase = document.querySelector("base[href]");
    const baseUrl = resolve(existingBase?.getAttribute("href") ?? "", address) ?? address;
    const base = existingBase ?? document.createElement("base");
    base.setAttribute("href", baseUrl);
    document.head.prepend(base);
    return baseUrl;
  }

  private labelHeadings(document: Document): Map<string, Element> {
    const originals = new Map<string, Element>();
    for (const heading of document.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
      const key = String(originals.size);
      originals.set(key, heading.cloneNode(true) as Element);
      heading.setAttribute(HEADING_KEY, key);
    }
    return originals;
  }

  /** Defuddle reduces headings to plain text without an id. */
  private restoreHeadings(article: Document, originals: Map<string, Element>): void {
    for (const heading of article.querySelectorAll(`[${HEADING_KEY}]`)) {
      const original = originals.get(heading.getAttribute(HEADING_KEY) ?? "");
      if (!original) continue;
      heading.removeAttribute(HEADING_KEY);
      if (original.id) heading.id = original.id;
      // These are links to the heading itself, or footnotes that have since been renumbered.
      const hasInPageLink = original.querySelector(`a[href^="#"]`) !== null;
      if (!hasInPageLink) heading.replaceChildren(...original.childNodes);
    }
  }

  private removeControls(document: Document): void {
    // The sanitizer keeps a forbidden element's contents, which here would be stray icons.
    for (const button of document.querySelectorAll("button")) button.remove();
  }

  private replaceEmbeds(document: Document, baseUrl: string): void {
    for (const frame of document.querySelectorAll("iframe")) {
      const address = resolve(frame.getAttribute("src") ?? "", baseUrl);
      if (!address) continue;
      const link = document.createElement("a");
      link.href = address;
      link.textContent = `Embedded content from ${new URL(address).hostname}`;
      const paragraph = document.createElement("p");
      paragraph.append(link);
      frame.replaceWith(paragraph);
    }
  }

  private resolveAddresses(document: Document, baseUrl: string, address: string): void {
    for (const [tag, attribute] of LINK_ATTRIBUTES) {
      for (const element of document.querySelectorAll(`${tag}[${attribute}]`)) {
        const address = resolve(element.getAttribute(attribute) ?? "", baseUrl);
        if (address) element.setAttribute(attribute, address);
        else element.removeAttribute(attribute);
      }
    }

    const pageAddresses = [resolve("#", baseUrl), resolve("#", address)];
    for (const link of document.querySelectorAll("a[href]")) {
      const [page, fragment] = (link.getAttribute("href") ?? "").split("#", 2);
      if (!fragment || !pageAddresses.includes(`${page}#`)) continue;
      const target = this.findTarget(document, fragment);
      if (target) link.setAttribute("href", `#${target}`);
    }
  }

  private findTarget(document: Document, fragment: string): string | null {
    if (document.getElementById(fragment)) return fragment;
    try {
      const decoded = decodeURIComponent(fragment);
      return document.getElementById(decoded) ? decoded : null;
    } catch {
      return null;
    }
  }

  private findImages(document: Document): ArticleImage[] {
    const images: ArticleImage[] = [];
    for (const [tag, attribute] of IMAGE_ATTRIBUTES) {
      for (const element of document.querySelectorAll(`${tag}[${attribute}]`)) {
        const url = element.getAttribute(attribute) ?? "";
        const isOnWeb = /^https?:/i.test(url) && URL.canParse(url);
        if (isOnWeb) images.push({ element, attribute, url });
      }
    }
    return images;
  }

  /** Has a link from an image to another size of itself open the saved image instead. */
  private linkToSaved({ element, url }: ArticleImage, address: string): void {
    // Browsers refuse to open data addresses, which SVGs have.
    if (!address.startsWith("blob:")) return;
    const link = element.closest("a[href]");
    const target = link?.getAttribute("href") ?? "";
    if (!link || !URL.canParse(target)) return;
    const fileName = findFileName(url);
    const isSameImage = fileName !== null && findFileName(target) === fileName;
    if (isSameImage) link.setAttribute("href", address);
  }

  private holdMedia(document: Document): void {
    for (const media of document.querySelectorAll("video, audio")) {
      media.setAttribute("preload", "none");
      media.removeAttribute("autoplay");
    }
  }

  /** Drops what would load from the web without being one of the listed images. */
  private removeHiddenLoads(document: Document): void {
    for (const element of document.querySelectorAll("[background]")) element.removeAttribute("background");
    for (const element of document.querySelectorAll("svg, svg *")) {
      for (const { name, value } of [...element.attributes]) {
        const isLink = element.localName === "a";
        const isAddress = !isLink && /^(xlink:)?href$/.test(name) && !/^\s*(#|data:)/i.test(value);
        const isStyledFromElsewhere = /url\(\s*["']?(?!["'#\s])/i.test(value);
        if (isAddress || isStyledFromElsewhere) element.removeAttribute(name);
      }
    }
  }

  private prepareImages(document: Document): void {
    for (const image of document.querySelectorAll("img")) {
      image.setAttribute("loading", "lazy");
      // Some sites refuse images to readers that announce another site.
      image.setAttribute("referrerpolicy", "no-referrer");
    }
  }
}
