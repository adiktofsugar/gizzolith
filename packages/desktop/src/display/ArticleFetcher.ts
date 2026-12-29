import { HttpFetcher, type HttpResponse } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";

export type FetchedArticle =
  | { kind: "pdf"; contents: Uint8Array }
  | { kind: "html"; page: string; url: string };

const PDF_SIGNATURE = "%PDF-";

function isPdf(response: HttpResponse): boolean {
  const start = new TextDecoder("latin1").decode(response.body.subarray(0, PDF_SIGNATURE.length));
  return start === PDF_SIGNATURE;
}

/** Tells from the address alone, before anything is fetched. */
export function isDocumentAddress(address: string): boolean {
  const path = URL.parse(address)?.pathname ?? "";
  return /\.pdf$/i.test(path);
}

/** Gets a post from its own page, for feeds that don't include all of it. */
@injectable()
export class ArticleFetcher {
  constructor(private readonly http = inject(HttpFetcher)) {}

  async fetch(url: string, timeoutMs?: number): Promise<FetchedArticle> {
    const response = await this.http.get(url, { timeoutMs });
    response.assertSuccess();
    if (isPdf(response)) return { kind: "pdf", contents: response.body };
    return { kind: "html", page: response.text(), url: response.finalUrl };
  }
}
