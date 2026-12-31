import type { SavedImage } from "./ContentCache.ts";

/** Gives saved images addresses that the page can show them from. Supplied by the app that hosts core. */
export abstract class ImageAddresses {
  /** Returns each image's new address by its old one. They take up memory until they're released. */
  abstract create(images: Map<string, SavedImage>): Map<string, string>;
  abstract release(addresses: Map<string, string>): void;
}
