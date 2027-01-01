import net from "node:net";
import { inject, injectable } from "@needle-di/core";
import { DEFAULT_FETCH_TIMEOUT_MS, type FetchOptions, type HttpFetcher } from "../src/HttpFetcher.ts";
import { HttpResponse } from "../src/HttpResponse.ts";

// Node only waits 250 ms for a connection by default, which many sites can't manage while others are loading too.
const CONNECTION_TIMEOUT_MS = 5000;
const USER_AGENT = "small-web-feed-indexer/1.0";

net.setDefaultAutoSelectFamilyAttemptTimeout(CONNECTION_TIMEOUT_MS);

export class NodeHttpConfig {
  /** A bigger response fails. */
  readonly maxBodyBytes: number;

  constructor({ maxBodyBytes }: { maxBodyBytes: number }) {
    this.maxBodyBytes = maxBodyBytes;
  }
}

@injectable()
export class NodeHttpFetcher implements HttpFetcher {
  constructor(private readonly config = inject(NodeHttpConfig)) {}

  async get(url: string, options: FetchOptions = {}): Promise<HttpResponse> {
    const { headers, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS } = options;
    const response = await fetch(url, {
      headers: { "user-agent": USER_AGENT, ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await this.readBody(response);
    const details = {
      status: response.status,
      headers: Object.fromEntries(response.headers),
      finalUrl: response.url,
    };
    return new HttpResponse(details, body);
  }

  private async readBody(response: Response): Promise<Uint8Array> {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
      size += chunk.byteLength;
      if (size > this.config.maxBodyBytes) throw new Error("The response is too big");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}
