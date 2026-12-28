import type { HttpResponseDetails } from "@feed-reader/core";

/** Carries a relayed site's own status and headers, so the browser doesn't act on them. */
export const UPSTREAM_HEADER = "x-upstream-response";

export function encodeUpstream(details: HttpResponseDetails): string {
  return encodeURIComponent(JSON.stringify(details));
}

export function decodeUpstream(header: string): HttpResponseDetails {
  return JSON.parse(decodeURIComponent(header)) as HttpResponseDetails;
}
