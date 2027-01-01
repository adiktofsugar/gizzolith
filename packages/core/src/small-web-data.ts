/// <reference path="./raw-files.d.ts" />
import { InjectionToken } from "@needle-di/core";
import { parseSmallWebList, type SmallWebFeed } from "./small-web-list.ts";
import { SmallWebVectorFiles } from "./SmallWebVectorFiles.ts";

// These are many megabytes together, so they're async to only be loaded for a search. Whatever injects them has to be
// requested with `injectAsync` or `getAsync`.

/** The copy of Kagi's Small Web list that comes with the app. `pnpm update:small-web` updates it. */
export const SMALL_WEB_FEEDS = new InjectionToken<SmallWebFeed[]>("SMALL_WEB_FEEDS", {
  async: true,
  factory: async () => {
    const list = await import("./small-web-feeds.tsv?raw");
    return parseSmallWebList(list.default);
  },
});

/** In the same order as the feeds. */
export const SMALL_WEB_FEED_VECTOR_BYTES = new InjectionToken<Int8Array>("SMALL_WEB_FEED_VECTOR_BYTES", {
  async: true,
  factory: (container) => container.get(SmallWebVectorFiles).loadFeeds(),
});

/** In the order of the tokenizer's vocabulary. */
export const SMALL_WEB_WORD_VECTOR_BYTES = new InjectionToken<Int8Array>("SMALL_WEB_WORD_VECTOR_BYTES", {
  async: true,
  factory: (container) => container.get(SmallWebVectorFiles).loadWords(),
});

export const SMALL_WEB_TOKENIZER_JSON = new InjectionToken<string>("SMALL_WEB_TOKENIZER_JSON", {
  async: true,
  factory: async () => {
    const tokenizer = await import("./small-web-word-vectors-tokenizer.json?raw");
    return tokenizer.default;
  },
});
