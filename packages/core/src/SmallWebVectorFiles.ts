/** The vectors for searching the Small Web list by meaning. Supplied by the app that hosts core. */
export abstract class SmallWebVectorFiles {
  /** What's in `small-web-word-vectors.bin`. */
  abstract loadWords(): Promise<Int8Array>;
  /** What's in `small-web-vectors.bin`. */
  abstract loadFeeds(): Promise<Int8Array>;
}
