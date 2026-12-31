import type { HostPlatform, Platform } from "@feed-reader/core";
import { injectable } from "@needle-di/core";
import { platform } from "@tauri-apps/plugin-os";

const PLATFORMS: readonly string[] = ["android", "linux", "windows"] satisfies Platform[];

function isSupported(name: string): name is Platform {
  return PLATFORMS.includes(name);
}

@injectable()
export class TauriPlatform implements HostPlatform {
  readonly name: Platform;

  constructor() {
    const name = platform();
    if (!isSupported(name)) throw new Error(`This app doesn't support ${name}`);
    this.name = name;
  }
}
