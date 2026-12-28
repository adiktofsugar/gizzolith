import { injectable } from "@needle-di/core";

/** Talks to the backend that Vite runs during development. */
@injectable()
export class DevServerClient {
  async post(path: string, body: unknown = {}): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(path, { method: "POST", body: JSON.stringify(body) });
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
