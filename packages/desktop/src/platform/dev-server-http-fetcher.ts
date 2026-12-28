import { DEFAULT_FETCH_TIMEOUT_MS, type FetchOptions, type HttpFetcher, type HttpResponse } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { DevServerClient } from "./dev-server-client.ts";

@injectable()
export class DevServerHttpFetcher implements HttpFetcher {
  constructor(private readonly client = inject(DevServerClient)) {}

  async get(url: string, options: FetchOptions = {}): Promise<HttpResponse> {
    const { headers = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS } = options;
    const response = await this.client.post("/api/fetch", { url, headers, timeoutMs });
    const encodedDetails = response.headers.get("x-upstream-response") ?? "";
    const details = JSON.parse(decodeURIComponent(encodedDetails)) as Omit<HttpResponse, "body">;
    return { ...details, body: await this.readBody(response) };
  }

  private async readBody(response: Response): Promise<Uint8Array> {
    try {
      return new Uint8Array(await response.arrayBuffer());
    } catch (cause) {
      // The status was already sent, so the dev server can only report a late failure by hanging up.
      throw new Error("The download stopped or timed out before it finished", { cause });
    }
  }
}
