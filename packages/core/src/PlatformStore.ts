import { inject, injectable } from "@needle-di/core";
import { HostPlatform, type Platform } from "./HostPlatform.ts";

/** What the app is running on, for anything that differs between platforms. */
@injectable()
export class PlatformStore {
  readonly platform: Platform;

  constructor(host = inject(HostPlatform)) {
    this.platform = host.name;
  }
}
