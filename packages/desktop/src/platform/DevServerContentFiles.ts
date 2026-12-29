import type { ContentFileName, ContentFiles, ContentKey } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { DevServerClient } from "./DevServerClient.ts";

const HTTP_NO_CONTENT = 204;

@injectable()
export class DevServerContentFiles implements ContentFiles {
  constructor(private readonly client = inject(DevServerClient)) {}

  async read({ feedUrl, guid }: ContentKey, name: ContentFileName): Promise<Uint8Array | null> {
    const response = await this.client.api.content.$get({ query: { feedUrl, guid, name } });
    if (response.status === HTTP_NO_CONTENT) return null;
    return new Uint8Array(await response.arrayBuffer());
  }

  async write({ feedUrl, guid }: ContentKey, name: ContentFileName, contents: Uint8Array): Promise<void> {
    const body = new Blob([new Uint8Array(contents)]);
    await this.client.api.content.$put({ query: { feedUrl, guid, name } }, { init: { body } });
  }

  async delete({ feedUrl, guid }: ContentKey, name: ContentFileName): Promise<void> {
    await this.client.api.content.$delete({ query: { feedUrl, guid, name } });
  }
}
