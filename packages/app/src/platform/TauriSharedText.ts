import type { SharedText } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { listen } from "@tauri-apps/api/event";
import { TauriCommands } from "./TauriCommands.ts";

const TEXT_PREFIX = "data:text/plain,";

/**
 * Tauri passes on a bare link as it is, other text as a `data:` URL, and attachments, such as the page preview that
 * Chrome adds, as `content:` URLs.
 */
function readText(sharedUrl: string): string | null {
  if (sharedUrl.startsWith(TEXT_PREFIX)) return decodeURIComponent(sharedUrl.slice(TEXT_PREFIX.length));
  const isAttachment = /^(content|file):/i.test(sharedUrl);
  return isAttachment ? null : sharedUrl;
}

@injectable()
export class TauriSharedText implements SharedText {
  constructor(private readonly commands = inject(TauriCommands)) {}

  async take(): Promise<string[]> {
    const sharedUrls = await this.commands.run<string[]>("take_shared_urls");
    return sharedUrls.map(readText).filter((text) => text !== null);
  }

  async onArrival(listener: () => void): Promise<void> {
    await listen("shared", listener);
  }
}
