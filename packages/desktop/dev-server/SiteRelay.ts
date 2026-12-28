import { Agent, fetch } from "undici";
import type { RelayRequest } from "./dev-api.ts";
import { encodeUpstream, UPSTREAM_HEADER } from "./upstream-header.ts";

const TIMEOUT_CODES = new Set(["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"]);
/** The part of a fetch's timeout spent on one of a site's addresses before trying the next. */
const SHARE_PER_ADDRESS = 0.1;
const USER_AGENT = "Mozilla/5.0 (compatible; feed-reader)";

/** Fetches sites on the browser's behalf, since CORS stops it from reading most of them. */
export class SiteRelay {
  async fetch({ url, headers, timeoutMs }: RelayRequest): Promise<Response> {
    // Node gives each address 250 ms by default, which distant sites can't always meet.
    const timeoutPerAddress = Math.ceil(timeoutMs * SHARE_PER_ADDRESS);
    const agent = new Agent({
      autoSelectFamily: true,
      autoSelectFamilyAttemptTimeout: timeoutPerAddress,
      connect: { timeout: timeoutMs },
      headersTimeout: timeoutMs,
      bodyTimeout: timeoutMs,
    });
    try {
      const upstream = await fetch(url, {
        dispatcher: agent,
        headers: { "user-agent": USER_AGENT, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const details = {
        status: upstream.status,
        headers: Object.fromEntries(upstream.headers),
        finalUrl: upstream.url,
      };
      return new Response(upstream.body as ReadableStream | null, {
        headers: { "content-type": "application/octet-stream", [UPSTREAM_HEADER]: encodeUpstream(details) },
      });
    } catch (cause) {
      throw new Error(this.describeFailure(cause), { cause });
    } finally {
      // Closing waits for the body, which is still downloading at this point.
      void agent.close();
    }
  }

  private describeFailure(error: unknown): string {
    if (!(error instanceof Error)) return String(error);
    // Node's fetch reports every network failure as "fetch failed" and puts the reason in the cause.
    const cause = error.cause instanceof Error ? error.cause : error;
    // A site with several addresses fails with one error for each, and no message overall.
    const reasons: NodeJS.ErrnoException[] = cause instanceof AggregateError ? cause.errors : [cause];
    const isTimeout = reasons.some(({ name, code }) => name === "TimeoutError" || TIMEOUT_CODES.has(code ?? ""));
    if (isTimeout) return "The site took too long to answer";
    return reasons[0]?.message || error.message;
  }
}
