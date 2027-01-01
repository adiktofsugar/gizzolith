/// <reference path="./raw-files.d.ts" />
import { injectable } from "@needle-di/core";
import { parseSmallWebList, type SmallWebFeed } from "./small-web-list.ts";

/** The copy of Kagi's Small Web list that comes with the app. `pnpm update:small-web` updates it. */
@injectable()
export class SmallWebList {
  async load(): Promise<SmallWebFeed[]> {
    // It's several megabytes, so it's only loaded for a search.
    const { default: text } = await import("./small-web-feeds.tsv?raw");
    return parseSmallWebList(text);
  }
}
