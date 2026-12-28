import { injectable } from "@needle-di/core";
import { hc } from "hono/client";
import type { DevApi } from "../../dev-server/dev-api.ts";

/** Talks to the backend that Vite runs during development. */
@injectable()
export class DevServerClient {
  /** Calls reject when the dev server reports a failure, so callers only handle success. */
  readonly api = hc<DevApi>("/", {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => this.request(input, init),
  }).api;

  private async request(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(input, init);
    } catch (cause) {
      throw new Error("The dev server isn't responding", { cause });
    }
    if (!response.ok) throw new Error(await this.readFailure(response));
    return response;
  }

  private async readFailure(response: Response): Promise<string> {
    try {
      const { error } = (await response.json()) as { error: string };
      return error;
    } catch {
      return `The dev server answered with HTTP ${response.status}`;
    }
  }
}
