/** Identifies a post without its library id, which can point elsewhere after restoring a snapshot. */
export interface ContentKey {
  feedUrl: string;
  guid: string;
}

export const CONTENT_FILE_NAMES = ["feed.html", "site.html", "site.pdf"] as const;

/** An image shown by any version of the post, named after a hash of its address. */
export type ImageFileName = `image-${string}`;

export type ContentFileName = (typeof CONTENT_FILE_NAMES)[number] | ImageFileName;

/** A folder of files for each post. Supplied by the app that hosts core, which decides where they live. */
export abstract class ContentFiles {
  /** Returns null when there's no such file. */
  abstract read(key: ContentKey, name: ContentFileName): Promise<Uint8Array | null>;
  /** Replaces the whole file, or leaves it as it was when that fails. */
  abstract write(key: ContentKey, name: ContentFileName, contents: Uint8Array): Promise<void>;
  /** Does nothing when there's no such file. */
  abstract delete(key: ContentKey, name: ContentFileName): Promise<void>;
}
