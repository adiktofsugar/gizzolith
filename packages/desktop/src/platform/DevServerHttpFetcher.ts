import { DEFAULT_FETCH_TIMEOUT_MS, type FetchOptions, type HttpFetcher, HttpResponse } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { decodeUpstream, UPSTREAM_HEADER } from "../../dev-server/upstream-header.ts";
import { DevServerClient } from "./DevServerClient.ts";

@injectable()
export class DevServerHttpFetcher implements HttpFetcher {
  constructor(private readonly client = inject(DevServerClient)) {}

  async get(url: string, options: FetchOptions = {}): Promise<HttpResponse> {
    const { headers = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS } = options;
    const response = await this.client.api.fetch.$post({ json: { url, headers, timeoutMs } });
    const details = decodeUpstream(response.headers.get(UPSTREAM_HEADER) ?? "");
    return new HttpResponse(details, await this.readBody(response));
  }

  private async readBody(response: Pick<Response, "arrayBuffer">): Promise<Uint8Array> {
    try {
      return new Uint8Array(await response.arrayBuffer());
    } catch (cause) {
      // The status was already sent, so the dev server can only report a late failure by hanging up.
      throw new Error("The download stopped or timed out before it finished", { cause });
    }
  }
}
