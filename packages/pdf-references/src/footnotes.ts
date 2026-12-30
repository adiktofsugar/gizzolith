import type { Box, PageLink, PdfFile, TextCharacter, TextLine } from "@feed-reader/reader-engine";
import { boxAround, centerOf, squaredDistanceToBox } from "@feed-reader/reader-engine/geometry";
import { find } from "linkifyjs";
import type { Mention, ReferenceTarget } from "./references.ts";

type FootnoteText = Pick<ReferenceTarget, "pageIndex" | "box" | "text">;

type PdfText = Pick<PdfFile, "pageLines" | "pageLinks">;

interface Label {
  text: string;
  box: Box;
  lineIndex: number;
  /** Whether it begins a line with words after it, as a note's own label does. */
  startsNote: boolean;
  /** Index of the first character after it. */
  end: number;
}

const RAISED_LABELS = /^(?:\d{1,3}|[*†‡§¶‖#]+|,)+$/;
const LABEL = /\d+|([*†‡§¶‖#])\1*/g;
const LETTER = /\p{L}/u;
const WORD = /\p{L}{2}/u;
const NUMBER = /^\d+$/;

const LARGEST_RAISED_SIZE = 0.85;
const SMALLEST_RAISE = 0.1;
const SIZE_TOLERANCE = 0.1;
/** Baseline to baseline, in multiples of the font size. */
const LARGEST_LINE_STEP = 1.45;
const LINE_STEP_TOLERANCE = 1.2;
const LARGEST_LABEL_GAP = 36;
/** Links point near a note rather than exactly at it. */
const LARGEST_LINK_MISS = 40;

function isBlank(character: TextCharacter): boolean {
  return character.text.trim() === "";
}

function mainSize(characters: TextCharacter[]): number {
  const sizes = characters.filter((character) => !isBlank(character)).map((character) => character.size);
  return Math.max(0, ...sizes);
}

function textOf(characters: TextCharacter[]): string {
  return characters.map((character) => character.text).join("");
}

/** LaTeX prints footnote asterisks with a math symbol. */
function normalizeSymbols(text: string): string {
  return text.replaceAll("∗", "*");
}

/** The line's baseline beside a character, since lines can hold formulas with several. */
function baselineBeside(character: TextCharacter, fullSize: TextCharacter[]): number {
  const distanceTo = (other: TextCharacter) => Math.abs(other.box.x - character.box.x);
  const nearest = fullSize.reduce((best, other) => (distanceTo(other) < distanceTo(best) ? other : best));
  return nearest.baseline;
}

function findLabels(line: TextLine, lineIndex: number): Label[] {
  const { characters } = line;
  const size = mainSize(characters);
  const largestRaised = size * LARGEST_RAISED_SIZE;
  const fullSize = characters.filter((character) => !isBlank(character) && character.size > largestRaised);
  const isRaised = (character: TextCharacter) =>
    !isBlank(character) &&
    character.size <= largestRaised &&
    character.baseline < baselineBeside(character, fullSize) - size * SMALLEST_RAISE;

  const labels: Label[] = [];
  let start = 0;
  while (start < characters.length) {
    if (!isRaised(characters[start]!)) {
      start += 1;
      continue;
    }
    let end = start + 1;
    while (end < characters.length && isRaised(characters[end]!)) end += 1;

    const raised = normalizeSymbols(textOf(characters.slice(start, end)));
    // Letters mean it's something else, like "3rd" or an exponent.
    if (RAISED_LABELS.test(raised)) {
      for (const match of raised.matchAll(LABEL)) {
        const labelStart = start + match.index;
        const labelEnd = labelStart + match[0].length;
        const isFirst = characters.slice(0, labelStart).every(isBlank);
        labels.push({
          text: match[0],
          box: boxAround(characters.slice(labelStart, labelEnd).map((character) => character.box)),
          lineIndex,
          startsNote: isFirst && LETTER.test(textOf(characters.slice(labelEnd))),
          end: labelEnd,
        });
      }
    }
    start = end;
  }
  return labels;
}

/** MuPDF makes a separate line of a label that's far from its note's text. */
function attachHangingLabels(lines: TextLine[]): TextLine[] {
  const attached: TextLine[] = [];
  for (const line of lines) {
    const previous = attached.at(-1);
    if (previous && isHangingLabel(previous, line)) {
      attached.pop();
      const characters = [...previous.characters, ...line.characters];
      attached.push({ characters, baseline: line.baseline, box: boxAround([previous.box, line.box]) });
    } else {
      attached.push(line);
    }
  }
  return attached;
}

function isHangingLabel(label: TextLine, line: TextLine): boolean {
  if (!RAISED_LABELS.test(normalizeSymbols(textOf(label.characters)).trim())) return false;
  const gap = line.box.x - (label.box.x + label.box.width);
  const isBeside = gap >= 0 && gap <= LARGEST_LABEL_GAP;
  const isRaised = label.baseline < line.baseline && label.box.y + label.box.height > line.box.y;
  // Parts of a formula can be arranged the same way, but have no words.
  return isBeside && isRaised && WORD.test(textOf(line.characters));
}

function joinLines(text: string, nextLine: string): string {
  const SOFT_HYPHEN = "\u00ad";
  if (text.endsWith(SOFT_HYPHEN)) return text.slice(0, -1) + nextLine;

  const lastWord = text.split(/\s/).at(-1)!;
  const isSplitAtPunctuation = /[-/_?=&#%]$/.test(lastWord) || /^[-/_?=&#%]/.test(nextLine);
  // A period may also end the sentence, so what follows has to look like more of the address.
  const isSplitAtPeriod = lastWord.endsWith(".") && /^[^\s./]+[./][^\s]/.test(nextLine);
  const isSplitAddress = lastWord.includes("://") && (isSplitAtPunctuation || isSplitAtPeriod);
  if (isSplitAddress) return text + nextLine;

  const isSplitWord = /\p{L}-$/u.test(text) && /^\p{Ll}/u.test(nextLine);
  return isSplitWord ? text.slice(0, -1) + nextLine : `${text} ${nextLine}`;
}

function overlapsAcross(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width;
}

/** Reads from after a note's label to where its lines stop looking alike. */
function readNote(lines: TextLine[], start: Label, pageIndex: number): FootnoteText {
  const firstLine = lines[start.lineIndex]!;
  const firstCharacters = firstLine.characters.slice(start.end);
  const size = mainSize(firstCharacters);
  const boxes = [firstLine.box];
  let text = textOf(firstCharacters).trim();
  let baseline = firstLine.baseline;
  let largestStep = size * LARGEST_LINE_STEP;

  for (let index = start.lineIndex + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    const lineText = textOf(line.characters).trim();
    if (lineText === "") continue;
    if (Math.abs(mainSize(line.characters) - size) > size * SIZE_TOLERANCE) break;
    if (findLabels(line, index).some((label) => label.startsNote)) break;

    const step = line.baseline - baseline;
    // MuPDF splits a line at wide gaps.
    const isSameLine = Math.abs(step) < size / 2 && line.box.x > firstLine.box.x;
    const isNextLine = step > 0 && step <= largestStep && overlapsAcross(line.box, boxAround(boxes));
    if (!isSameLine && !isNextLine) break;
    if (isNextLine && !isSameLine) {
      largestStep = step * LINE_STEP_TOLERANCE;
      baseline = line.baseline;
    }
    text = joinLines(text, lineText);
    boxes.push(line.box);
  }
  return { pageIndex, box: boxAround(boxes), text };
}

/** A linked note's label needn't be raised, since the link already says what it is. */
function findPlainLabel(line: TextLine, lineIndex: number, text: string): Label | undefined {
  const lineText = normalizeSymbols(textOf(line.characters));
  const start = lineText.match(/^\s*[[(]?/)![0].length;
  if (!lineText.startsWith(text, start)) return undefined;
  const after = lineText.slice(start + text.length);
  const punctuation = after.match(/^[\])]?[.:]?(?=\s|\p{L})/u);
  if (!punctuation || !LETTER.test(after)) return undefined;
  const end = start + text.length + punctuation[0].length;
  return { text, box: line.box, lineIndex, startsNote: true, end };
}

function findLinkedNote(lines: TextLine[], link: PageLink, marker: string): Label | undefined {
  let nearest: Label | undefined;
  let nearestDistance = LARGEST_LINK_MISS;
  for (const [index, line] of lines.entries()) {
    const distance = Math.abs(line.box.y - link.target.point.y);
    if (distance >= nearestDistance) continue;
    const raised = findLabels(line, index).find((label) => label.startsNote && label.text === marker);
    const label = raised ?? findPlainLabel(line, index, marker);
    if (!label) continue;
    nearest = label;
    nearestDistance = distance;
  }
  return nearest;
}

function increases(labels: Label[]): boolean {
  return labels.every((label, index) => index === 0 || Number(labels[index - 1]!.text) < Number(label.text));
}

/**
 * Pairs raised labels in the text with notes on the same page. Like Zotero's footnote-refs.js, it skips
 * anything ambiguous, because a missing footnote is better than a wrong one.
 */
function matchLabels(labels: Label[]): [marker: Label, note: Label][] {
  const starts = labels.filter((label) => label.startsNote);
  const numbered = starts.filter((label) => NUMBER.test(label.text));
  const areNumbersOrdered = increases(numbered);

  return starts.flatMap((note) => {
    const isNumber = NUMBER.test(note.text);
    if (isNumber && !areNumbersOrdered) return [];
    if (starts.filter((other) => other.text === note.text).length > 1) return [];
    const markers = labels.filter(
      (label) => !label.startsNote && label.text === note.text && label.box.y < note.box.y,
    );
    // Authors often share a symbol, but a repeated number is more likely an exponent.
    if (isNumber && markers.length > 1) return [];
    return markers.map((marker): [Label, Label] => [marker, note]);
  });
}

function isWebAddress(address: string): boolean {
  // Otherwise "utils.py" counts as a site in Paraguay.
  return /^(https?:\/\/|www\.)/i.test(address);
}

function toMention(marker: Label, note: FootnoteText, pageIndex: number): Mention {
  const addresses = find(note.text, "url", { defaultProtocol: "https", validate: isWebAddress });
  const links = addresses.map(({ start, end, href }) => ({ start, end, url: href }));
  return {
    kind: "footnote",
    text: marker.text,
    marks: [{ pageIndex, boxes: [marker.box], targetIndex: 0 }],
    targets: [{ label: marker.text, links, ...note }],
  };
}

/**
 * Finds the footnotes referred to on a page, using the PDF's links where it has them. Zotero's worker only finds notes
 * that are the last thing on a page, so it misses many in two columns.
 */
export function findFootnotes(pdf: PdfText, pageIndex: number): Mention[] {
  const lines = attachHangingLabels(pdf.pageLines(pageIndex));
  const labels = lines.flatMap(findLabels);
  const footnotes = new Map<Label, Mention>();
  const add = (marker: Label, note: FootnoteText) =>
    footnotes.set(marker, toMention(marker, note, pageIndex));

  for (const link of pdf.pageLinks(pageIndex)) {
    const marker = labels.find((label) => squaredDistanceToBox(link.box, centerOf(label.box)) === 0);
    if (!marker) continue;
    const targetPage = link.target.pageIndex;
    const targetLines = targetPage === pageIndex ? lines : attachHangingLabels(pdf.pageLines(targetPage));
    const start = findLinkedNote(targetLines, link, marker.text);
    const isItself = targetPage === pageIndex && start?.lineIndex === marker.lineIndex;
    if (start && !isItself) add(marker, readNote(targetLines, start, targetPage));
  }
  for (const [marker, start] of matchLabels(labels)) {
    if (!footnotes.has(marker)) add(marker, readNote(lines, start, pageIndex));
  }
  return [...footnotes.values()];
}
