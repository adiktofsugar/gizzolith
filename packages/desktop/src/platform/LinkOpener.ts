import { inject, injectable } from "@needle-di/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { fromUint8Array } from "js-base64";
import { reportError } from "../ui/hooks.ts";
import { TauriCommands } from "./TauriCommands.ts";

/** Uses the system's default browser for web addresses, and its default image viewer for saved images. */
@injectable()
export class LinkOpener {
  constructor(private readonly commands = inject(TauriCommands)) {}

  open(url: string): void {
    // Saved images have addresses that only mean something in this page.
    const isSavedImage = url.startsWith("blob:") || url.startsWith("data:");
    const opening = isSavedImage ? this.openImage(url) : openUrl(url);
    opening.catch(reportError);
  }

  private async openImage(url: string): Promise<void> {
    const response = await fetch(url);
    const image = await response.blob();
    const contents = new Uint8Array(await image.arrayBuffer());
    await this.commands.run("open_image", { mediaType: image.type, contents: fromUint8Array(contents) });
  }
}
