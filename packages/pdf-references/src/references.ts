import type { Box } from "@feed-reader/reader-engine";

/** "figure" includes tables. */
export type MentionKind = "citation" | "footnote" | "figure";

export interface TextLink {
  /** Where it is in the text, with `end` just after it. */
  start: number;
  end: number;
  url: string;
}

export interface ReferenceTarget {
  /** "3" for entry [3], or "Table 2". Author-year entries have none. */
  label?: string;
  /** Without the label. */
  text: string;
  links: TextLink[];
  pageIndex: number;
  /** In PDF points from the page's top left, like every box here. */
  box: Box;
}

/** A part of a mention that can be tapped. */
export interface Mark {
  pageIndex: number;
  /** One per line of text. */
  boxes: Box[];
  /** Which of the mention's targets it refers to, or the first for a range. */
  targetIndex: number;
}

/** Things referred to together. "[3, 7]" has a mark for each number, and "[2-5]" has one mark with four targets. */
export interface Mention {
  kind: MentionKind;
  text: string;
  marks: Mark[];
  targets: ReferenceTarget[];
}

export interface WebLink {
  url: string;
  pageIndex: number;
  boxes: Box[];
}

/** What a PDF's text refers to. Plain JSON, so any tool in any language can produce it. */
export interface PdfReferences {
  mentions: Mention[];
  webLinks: WebLink[];
}
