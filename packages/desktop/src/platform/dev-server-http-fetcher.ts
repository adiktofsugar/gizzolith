import type { HttpFetcher, HttpResponse } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { DevServerClient } from "./dev-server-client.ts";

@injectable()
export class DevServerHttpFetcher implements HttpFetcher {
  constructor(private readonly client = inject(DevServerClient)) {}

  async get(url: string, headers: Record<string, string> = {}): Promise<HttpResponse> {
    const response = await this.client.post("/api/fetch", { url, headers });
    const encodedDetails = response.headers.get("x-upstream-response") ?? "";
    const details = JSON.parse(decodeURIComponent(encodedDetails)) as Omit<HttpResponse, "body">;
    return { ...details, body: new Uint8Array(await response.arrayBuffer()) };
  }
}
