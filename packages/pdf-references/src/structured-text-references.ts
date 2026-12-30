import type {
  PageInfo,
  PageRect,
  RefPath,
  StructuredDocumentText,
  TextNode,
} from "../vendor/document-worker/structured-document-text/schema.d.ts";
import { getLogicalBlockText, getPartChain } from "../vendor/document-worker/structured-document-text/src/parts.js";
import { type CharacterPlaces, locateCharacters, placeCharacters, toPageBox } from "./located-text.ts";
import type { Mark, Mention, MentionKind, PdfReferences, ReferenceTarget, TextLink, WebLink } from "./references.ts";
import { repairAddresses } from "./web-addresses.ts";

/** Any part of the document that isn't text itself. */
interface Block {
  type?: string;
  reference?: boolean;
  anchor?: { pageRects?: PageRect[] };
  content?: Node[];
}
type Node = Block | TextNode;

const ENTRY_LABEL = /^\s*(?:\[([^\]\s]{1,12})\]|\((\d{1,3})\)|(\d{1,3})(?:[.)]|(?=\s|\p{L})))\s*/u;
const CAPTION_LABEL = /^\s*(\p{L}+\.?\s*[\p{L}.]{0,3}\d+(?:\.\d+)*\p{Ll}?)(?!\p{L})[.:]?\s*/u;
const NUMBER_OR_RANGE = /\d+(?:\s*[-–]\s*\d+)?/g;
/** What can stand between things referred to together, as in "[3], [7]" or "(Ada 1843; Hopper 1952)". */
const LIST_SEPARATOR = /^[\s,;]*$/;
/** As in "[3]–[7]", where the worker only finds the ends. */
const RANGE_SEPARATOR = /^\s*[-–—]\s*$/;
const LARGEST_RANGE = 100;

function isText(node: Node): node is TextNode {
  return "text" in node;
}

function findBlock(document: StructuredDocumentText, path: RefPath): Block | undefined {
  let node: Node | undefined = document as Block;
  for (const index of path) {
    if (!node || isText(node)) return undefined;
    node = node.content?.[index];
  }
  return node && !isText(node) ? node : undefined;
}

/** Blocks that directly hold text, in reading order. */
function* textBlocks(block: Block): Generator<{ block: Block; nodes: TextNode[] }> {
  const children = block.content ?? [];
  const nodes = children.filter(isText);
  if (nodes.length > 0) yield { block, nodes };
  for (const child of children) if (!isText(child)) yield* textBlocks(child);
}

/** The worker doesn't say what a mention is, so this goes by what it points to. */
function kindOf(marker: TextNode, target: Block, targetText: string, isOnSamePage: boolean): MentionKind | undefined {
  const markerText = marker.text.trim();
  const isLabelOfTarget = markerText !== "" && targetText.trimStart().startsWith(markerText);
  // Notes can also be references, as in legal writing.
  if (marker.style?.sup && isLabelOfTarget) return "footnote";
  if (target.reference) return "citation";
  // Not every raised marker is recognized as one. Elsewhere, this would match a page number in a table of contents.
  const isNote = target.type === "paragraph" || target.type === "listitem";
  if (isNote && isLabelOfTarget && isOnSamePage) return "footnote";
  if (target.type === "caption") return "figure";
  // What's left is links to sections, page numbers and equations, which have nothing to show in a note.
  return undefined;
}

function splitLabel(kind: MentionKind, text: string, marker: string): { label?: string; text: string } {
  const symbol = kind === "footnote" && text.trimStart().startsWith(marker) ? marker : undefined;
  if (symbol) return { label: symbol, text: text.trimStart().slice(symbol.length).trimStart() };
  const match = text.match(kind === "figure" ? CAPTION_LABEL : ENTRY_LABEL);
  const label = match?.slice(1).find((group) => group !== undefined);
  return match && label ? { label, text: text.slice(match[0].length) } : { text: text.trimStart() };
}

export function readReferences(document: StructuredDocumentText): PdfReferences {
  return new ReferenceReader(document).read();
}

class ReferenceReader {
  readonly #document: StructuredDocumentText;
  readonly #pages: PageInfo[];
  readonly #blocks: { block: Block; nodes: TextNode[] }[];
  #numberedEntries: Map<number, RefPath> | undefined;

  constructor(document: StructuredDocumentText) {
    // Repairing addresses changes the text.
    this.#document = structuredClone(document);
    this.#pages = this.#document.catalog.pages;
    this.#blocks = [...textBlocks(this.#document as Block)];
  }

  read(): PdfReferences {
    const webLinks: WebLink[] = this.#blocks.flatMap(({ nodes }) => repairAddresses(nodes, this.#pages));
    const mentions = this.#blocks.flatMap(({ block, nodes }) => this.#readMentions(block, nodes));
    return { mentions, webLinks };
  }

  #readMentions(block: Block, nodes: TextNode[]): Mention[] {
    const mentions: Mention[] = [];
    let previous: Mention | undefined;
    let between = "";
    for (const node of nodes) {
      const mention = this.#readMention(block, node);
      if (!mention) {
        between += node.text;
        continue;
      }
      const isRange = RANGE_SEPARATOR.test(between);
      if (previous && previous.kind === mention.kind && (isRange || LIST_SEPARATOR.test(between))) {
        if (isRange) previous.targets.push(...this.#findEntriesBetween(previous.targets.at(-1), mention.targets[0]));
        const offset = previous.targets.length;
        previous.text += between + mention.text;
        previous.targets.push(...mention.targets);
        previous.marks.push(...mention.marks.map((mark) => ({ ...mark, targetIndex: mark.targetIndex + offset })));
      } else {
        mentions.push(mention);
        previous = mention;
      }
      between = "";
    }
    return mentions;
  }

  #findEntriesBetween(first: ReferenceTarget | undefined, last: ReferenceTarget | undefined): ReferenceTarget[] {
    const start = Number(first?.label);
    const end = Number(last?.label);
    if (!(end - start > 1 && end - start <= LARGEST_RANGE)) return [];
    this.#numberedEntries ??= this.#findNumberedEntries();
    const targets: ReferenceTarget[] = [];
    for (let number = start + 1; number < end; number += 1) {
      const path = this.#numberedEntries.get(number);
      const text = path && getLogicalBlockText(this.#document, path);
      const target = path && this.#readTarget("citation", path, text ?? "", String(number));
      if (target) targets.push(target);
    }
    return targets;
  }

  #findNumberedEntries(): Map<number, RefPath> {
    const entries = new Map<number, RefPath>();
    const visit = (block: Block, path: number[]): void => {
      for (const [index, child] of (block.content ?? []).entries()) {
        if (isText(child)) continue;
        const childPath = [...path, index] as number[] as RefPath;
        if (child.reference) {
          const { label } = splitLabel("citation", getLogicalBlockText(this.#document, childPath), "");
          const number = Number(label);
          if (label && Number.isInteger(number) && !entries.has(number)) entries.set(number, childPath);
        }
        visit(child, childPath);
      }
    };
    visit(this.#document as Block, []);
    return entries;
  }

  #readMention(block: Block, node: TextNode): Mention | undefined {
    let kind: MentionKind | undefined;
    const targets: ReferenceTarget[] = [];
    for (const path of node.refs ?? []) {
      const targetBlock = findBlock(this.#document, path);
      // A note's own label can link back to where it's mentioned.
      if (!targetBlock || targetBlock === block) continue;
      const text = getLogicalBlockText(this.#document, path);
      const markerPage = locateCharacters(node).find((character) => character !== undefined)?.pageIndex;
      const isOnSamePage = markerPage === targetBlock.anchor?.pageRects?.[0]?.[0];
      kind ??= kindOf(node, targetBlock, text, isOnSamePage);
      const target = kind && this.#readTarget(kind, path, text, node.text.trim());
      if (target) targets.push(target);
    }
    if (!kind || targets.length === 0) return undefined;
    const marks = this.#findMarks(node, targets);
    return marks.length > 0 ? { kind, text: node.text.trim(), marks, targets } : undefined;
  }

  #readTarget(kind: MentionKind, path: RefPath, wholeText: string, marker: string): ReferenceTarget | undefined {
    const rectangle = findBlock(this.#document, path)?.anchor?.pageRects?.[0];
    const page = rectangle && this.#pages[rectangle[0]];
    if (!page) return undefined;
    const [pageIndex, left, bottom, right, top] = rectangle;
    const { label, text } = splitLabel(kind, wholeText, marker);
    const links = this.#findLinks(path, text);
    return { label, text, links, pageIndex, box: toPageBox([left, bottom, right, top], page) };
  }

  #findLinks(path: RefPath, text: string): TextLink[] {
    const links: TextLink[] = [];
    let searchFrom = 0;
    const parts = getPartChain(this.#document, path).flatMap(({ block }) => [...textBlocks(block as Block)]);
    for (const node of parts.flatMap(({ nodes }) => nodes)) {
      const start = text.indexOf(node.text, searchFrom);
      if (start < 0) continue;
      searchFrom = start + node.text.length;
      if (node.target?.url) links.push({ start, end: searchFrom, url: node.target.url });
    }
    return links;
  }

  #findMarks(node: TextNode, targets: ReferenceTarget[]): Mark[] {
    const characters = locateCharacters(node);
    const place = (part: CharacterPlaces, targetIndex: number): Mark[] =>
      placeCharacters(part, this.#pages).map((placed) => ({ ...placed, targetIndex }));

    const numbers = [...node.text.matchAll(NUMBER_OR_RANGE)];
    if (targets.length > 1 && numbers.length > 1) {
      const targetIndexes = numbers.map(([number]) => {
        const first = number.match(/^\d+/)![0];
        return targets.findIndex((target) => target.label === first);
      });
      // Otherwise they're something else, such as years.
      if (!targetIndexes.includes(-1)) {
        return numbers.flatMap(({ 0: number, index }, position) =>
          place(characters.slice(index, index + number.length), targetIndexes[position]!),
        );
      }
    }
    return place(characters, 0);
  }
}
