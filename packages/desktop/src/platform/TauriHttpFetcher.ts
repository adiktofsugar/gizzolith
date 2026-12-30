import {
  DEFAULT_FETCH_TIMEOUT_MS,
  type FetchOptions,
  type HttpFetcher,
  HttpResponse,
  type HttpResponseDetails,
} from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { TauriCommands } from "./TauriCommands.ts";

@injectable()
export class TauriHttpFetcher implements HttpFetcher {
  constructor(private readonly commands = inject(TauriCommands)) {}

  async get(url: string, options: FetchOptions = {}): Promise<HttpResponse> {
    const { headers = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS } = options;
    const request = { url, headers, timeoutMs };
    const { details, contents } = await this.commands.runFramed<HttpResponseDetails>("fetch_site", { request });
    return new HttpResponse(details, contents);
  }
}
