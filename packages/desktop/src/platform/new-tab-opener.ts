import type { ExternalOpener } from "@feed-reader/core";
import { injectable } from "@needle-di/core";

@injectable()
export class NewTabOpener implements ExternalOpener {
  open(url: string): void {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
