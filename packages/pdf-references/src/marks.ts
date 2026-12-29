import { overlap } from "@feed-reader/reader-engine/geometry";
import type { Mark, Mention } from "./references.ts";

export function isSameMark(a: Mark, b: Mark): boolean {
  return a.pageIndex === b.pageIndex && a.boxes.some((boxA) => b.boxes.some((boxB) => overlap(boxA, boxB)));
}

export function overlapsAnyMark(mention: Mention, others: Mention[]): boolean {
  return others.some((other) => other.marks.some((mark) => mention.marks.some((own) => isSameMark(mark, own))));
}
