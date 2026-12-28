import { injectable } from "@needle-di/core";
import DOMPurify from "dompurify";

const LINK_ATTRIBUTES = [
  ["a", "href"],
  ["img", "src"],
  ["audio", "src"],
  ["video", "src"],
  ["video", "poster"],
  ["source", "src"],
] as const;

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

/** Turns HTML from a feed or a web page into plain article markup that's safe to show. */
@injectable()
export class ArticleCleaner {
  clean(html: string, baseUrl: string): string {
    const document = parse(html);
    this.removeControls(document);
    this.replaceEmbeds(document, baseUrl);
    this.markFootnotes(document);
    this.resolveAddresses(document, baseUrl);
    this.prepareImages(document);
    return DOMPurify.sanitize(document.body.innerHTML, {
      USE_PROFILES: { html: true, svg: true, mathMl: true },
      FORBID_TAGS: ["style", "form", "input", "textarea", "select"],
      FORBID_ATTR: ["style", "class", "srcset", "sizes"],
      ALLOW_DATA_ATTR: false,
      ADD_ATTR: ["referrerpolicy"],
    });
  }

  textLength(html: string): number {
    const text = parse(html).body.textContent ?? "";
    return text.replace(/\s+/g, " ").trim().length;
  }

  hasMedia(html: string): boolean {
    return parse(html).querySelector("img, video, audio, svg") !== null;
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

  /** Substack relies on its stylesheet to raise footnote numbers. */
  private markFootnotes(document: Document): void {
    for (const anchor of document.querySelectorAll("a.footnote-anchor")) {
      const superscript = document.createElement("sup");
      anchor.replaceWith(superscript);
      superscript.append(anchor);
    }
  }

  private resolveAddresses(document: Document, baseUrl: string): void {
    for (const [tag, attribute] of LINK_ATTRIBUTES) {
      for (const element of document.querySelectorAll(`${tag}[${attribute}]`)) {
        const address = resolve(element.getAttribute(attribute) ?? "", baseUrl);
        if (address) element.setAttribute(attribute, address);
        else element.removeAttribute(attribute);
      }
    }

    const pageAddress = resolve("#", baseUrl);
    for (const link of document.querySelectorAll("a[href]")) {
      const [page, fragment] = (link.getAttribute("href") ?? "").split("#", 2);
      if (!fragment || `${page}#` !== pageAddress) continue;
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

  private prepareImages(document: Document): void {
    for (const image of document.querySelectorAll("img")) {
      image.setAttribute("loading", "lazy");
      // Some sites refuse images to readers that announce another site.
      image.setAttribute("referrerpolicy", "no-referrer");
    }
  }
}
