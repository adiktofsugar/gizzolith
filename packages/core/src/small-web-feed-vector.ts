import { BYTE_SCALE, normalizeVector, type SmallWebWordVectors } from "./SmallWebWordVectors.ts";

interface FeedText {
  title: string | null;
  description: string | null;
}

/** What a feed is about, as a vector of bytes. Its posts count as much as what it says about itself. */
export function vectorizeFeed(
  words: SmallWebWordVectors,
  { title, description }: FeedText,
  postTitles: string[],
): Int8Array {
  const ownText = [title, description].filter((text) => text !== null).join(". ");
  const own = words.vectorize(ownText);
  const posts = words.vectorize(postTitles.join(". "));
  const sum = own.map((value, index) => value + posts[index]!);
  return Int8Array.from(normalizeVector(sum), (value) => Math.round(value * BYTE_SCALE));
}
