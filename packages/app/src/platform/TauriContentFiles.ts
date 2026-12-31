import type { ContentFileName, ContentFiles, ContentKey } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { fromUint8Array } from "js-base64";
import { TauriCommands } from "./TauriCommands.ts";

@injectable()
export class TauriContentFiles implements ContentFiles {
  constructor(private readonly commands = inject(TauriCommands)) {}

  async read({ feedUrl, guid }: ContentKey, name: ContentFileName): Promise<Uint8Array | null> {
    const { details: exists, contents } = await this.commands.runFramed<boolean>("read_content", {
      key: { feedUrl, guid },
      name,
    });
    return exists ? contents : null;
  }

  async write({ feedUrl, guid }: ContentKey, name: ContentFileName, contents: Uint8Array): Promise<void> {
    // On Android, Tauri would turn an array into a JSON list of numbers.
    await this.commands.run("write_content", { key: { feedUrl, guid }, name, contents: fromUint8Array(contents) });
  }

  async delete({ feedUrl, guid }: ContentKey, name: ContentFileName): Promise<void> {
    await this.commands.run("delete_content", { key: { feedUrl, guid }, name });
  }
}
