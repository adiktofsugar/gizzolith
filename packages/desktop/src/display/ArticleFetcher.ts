import { HttpFetcher, type HttpResponse } from "@feed-reader/core";
import { Readability } from "@mozilla/readability";
import { inject, injectable } from "@needle-di/core";

export type FetchedArticle =
  | { kind: "pdf"; contents: Uint8Array }
  /** `html` is null when no article could be picked out of the page. */
  | { kind: "html"; html: string | null; url: string };

const PDF_SIGNATURE = "%PDF-";

function isPdf(response: HttpResponse): boolean {
  const start = new TextDecoder("latin1").decode(response.body.subarray(0, PDF_SIGNATURE.length));
  return start === PDF_SIGNATURE;
}

/** Gets a post from its own page, for feeds that don't include all of it. */
@injectable()
export class ArticleFetcher {
  constructor(private readonly http = inject(HttpFetcher)) {}

  async fetch(url: string, timeoutMs?: number): Promise<FetchedArticle> {
    const response = await this.http.get(url, { timeoutMs });
    response.assertSuccess();
    if (isPdf(response)) return { kind: "pdf", contents: response.body };
    return { kind: "html", html: this.extract(response), url: response.finalUrl };
  }

  private extract(response: HttpResponse): string | null {
    const page = new DOMParser().parseFromString(response.text(), "text/html");
    // Readability resolves links against the document, whose address would otherwise be this app's.
    const existingBase = page.querySelector("base[href]");
    const base = existingBase ?? page.createElement("base");
    base.setAttribute("href", new URL(existingBase?.getAttribute("href") ?? "", response.finalUrl).href);
    page.head.prepend(base);
    return new Readability(page).parse()?.content ?? null;
  }
}
