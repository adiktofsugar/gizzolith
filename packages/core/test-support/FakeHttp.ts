import type { FetchOptions, HttpFetcher } from "../src/HttpFetcher.ts";
import { HttpResponse } from "../src/HttpResponse.ts";

interface FakePage {
  body?: string | Uint8Array;
  status?: number;
  headers?: Record<string, string>;
}

/** Serves the given pages, answers 404 for other addresses, and can't connect to `unreachable` ones. */
export class FakeHttp implements HttpFetcher {
  readonly pages = new Map<string, FakePage>();
  readonly unreachable = new Set<string>();
  readonly requests: { url: string; headers: Record<string, string> }[] = [];

  async get(url: string, { headers = {} }: FetchOptions = {}): Promise<HttpResponse> {
    this.requests.push({ url, headers });
    if (this.unreachable.has(url)) throw new Error("could not connect");

    const page = this.pages.get(url) ?? { status: 404 };
    const etag = page.headers?.["etag"];
    const isUnchanged = etag !== undefined && headers["if-none-match"] === etag;
    const pageBody = typeof page.body === "string" ? new TextEncoder().encode(page.body) : page.body;
    const status = isUnchanged ? 304 : (page.status ?? 200);
    const body = isUnchanged || !pageBody ? new Uint8Array() : pageBody;
    return new HttpResponse({ status, headers: page.headers ?? {}, finalUrl: url }, body);
  }
}
