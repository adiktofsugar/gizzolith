import { inject, injectable } from "@needle-di/core";
import { HttpFetcher } from "./HttpFetcher.ts";
import type { HttpResponse } from "./HttpResponse.ts";
import { requestFromSite } from "./site-request.ts";

export type FetchedArticle =
  | { kind: "pdf"; contents: Uint8Array }
  | { kind: "html"; page: string; url: string };

const PDF_SIGNATURE = "%PDF-";
/** Nobody is waiting for most downloads, and a large PDF can take minutes. */
const TIMEOUT_MS = 10 * 60 * 1000;

function isPdf(response: HttpResponse): boolean {
  const start = new TextDecoder("latin1").decode(response.body.subarray(0, PDF_SIGNATURE.length));
  return start === PDF_SIGNATURE;
}

/** Gets a post from its own page, for feeds that don't include all of it. */
@injectable()
export class ArticleFetcher {
  constructor(private readonly http = inject(HttpFetcher)) {}

  async fetch(url: string): Promise<FetchedArticle> {
    const response = await requestFromSite(this.http, url, TIMEOUT_MS);
    if (isPdf(response)) return { kind: "pdf", contents: response.body };
    return { kind: "html", page: response.text(), url: response.finalUrl };
  }
}
