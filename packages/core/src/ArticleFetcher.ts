import { inject, injectable } from "@needle-di/core";
import { HttpFetcher } from "./HttpFetcher.ts";
import type { HttpResponse } from "./HttpResponse.ts";
import { describeError } from "./plain-text.ts";

export type FetchedArticle =
  | { kind: "pdf"; contents: Uint8Array }
  | { kind: "html"; page: string; url: string };

/** There was no answer at all, which says more about the connection than about the post. */
export class SiteUnreachableError extends Error {}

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
    const response = await this.request(url);
    response.assertSuccess();
    if (isPdf(response)) return { kind: "pdf", contents: response.body };
    return { kind: "html", page: response.text(), url: response.finalUrl };
  }

  private async request(url: string): Promise<HttpResponse> {
    try {
      return await this.http.get(url, { timeoutMs: TIMEOUT_MS });
    } catch (cause) {
      throw new SiteUnreachableError(describeError(cause), { cause });
    }
  }
}
