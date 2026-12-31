import type { SavedImage } from "@feed-reader/core";
import { injectable } from "@needle-di/core";

const SVG_TYPE = "image/svg+xml";

function createAddress({ contents, mediaType }: SavedImage): string {
  if (mediaType === SVG_TYPE) {
    // Opened in its own tab, an SVG can run scripts, and from a blob they'd have the same access as this app.
    const svg = new TextDecoder().decode(contents);
    return `data:${SVG_TYPE},${encodeURIComponent(svg)}`;
  }
  const blob = new Blob([new Uint8Array(contents)], { type: mediaType });
  return URL.createObjectURL(blob);
}

/** Gives saved images addresses that the page can show them from. */
@injectable()
export class ImageAddresses {
  /** Returns each image's new address by its old one. They take up memory until they're released. */
  create(images: Map<string, SavedImage>): Map<string, string> {
    const addresses = new Map<string, string>();
    for (const [url, image] of images) addresses.set(url, createAddress(image));
    return addresses;
  }

  release(addresses: Map<string, string>): void {
    // Does nothing to addresses that aren't blobs.
    for (const address of addresses.values()) URL.revokeObjectURL(address);
  }
}
