import { injectable } from "@needle-di/core";

@injectable()
export class NewTabOpener {
  open(url: string): void {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
