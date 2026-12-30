export type Platform = "android" | "linux" | "windows";

/** Supplied by the app that hosts core. */
export abstract class HostPlatform {
  abstract readonly name: Platform;
}
