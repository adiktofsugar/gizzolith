import type { HttpFetcher } from "./HttpFetcher.ts";
import type { HttpResponse } from "./HttpResponse.ts";
import { describeError } from "./plain-text.ts";

/** There was no answer at all, which says more about the connection than about what was asked for. */
export class SiteUnreachableError extends Error {}

export async function requestFromSite(http: HttpFetcher, url: string, timeoutMs: number): Promise<HttpResponse> {
  let response: HttpResponse;
  try {
    response = await http.get(url, { timeoutMs });
  } catch (cause) {
    throw new SiteUnreachableError(describeError(cause), { cause });
  }
  response.assertSuccess();
  return response;
}
