/// <reference path="./vendor-modules.d.ts" />
import type { PageInfo, TextNode } from "../vendor/document-worker/structured-document-text/schema.d.ts";
import { HEADER_LAST_IS_SOFT_HYPHEN } from "../vendor/document-worker/structured-document-text/src/pdf/constants.js";
import {
  buildRunData,
  parseTextMap,
  type PdfRectangle,
} from "../vendor/document-worker/structured-document-text/src/pdf/decode.js";
import type { Box } from "@feed-reader/reader-engine";
import { boxAround } from "@feed-reader/reader-engine/geometry";

export interface LocatedCharacter {
  pageIndex: number;
  rectangle: PdfRectangle;
  /** Counts lines within the text it came from. */
  line: number;
  /** A hyphen after it was left out, because it looked like it only split a word between lines. */
  isHyphenHidden: boolean;
}

export interface PlacedBoxes {
  pageIndex: number;
  boxes: Box[];
}

/** One for each UTF-16 unit of the text. Spaces have no position. */
export type CharacterPlaces = (LocatedCharacter | undefined)[];

export function locateCharacters(node: TextNode): CharacterPlaces {
  const textMap = node.anchor && "textMap" in node.anchor ? node.anchor.textMap : undefined;
  const located = parseTextMap(textMap).flatMap((run, line) => {
    const characters = buildRunData([run]);
    const endsWithHiddenHyphen = (run[0] & HEADER_LAST_IS_SOFT_HYPHEN) !== 0;
    return characters.map(
      ({ rect, pageIndex }, index): LocatedCharacter => ({
        pageIndex,
        rectangle: rect,
        line,
        isHyphenHidden: endsWithHiddenHyphen && index === characters.length - 1,
      }),
    );
  });
  let next = 0;
  return node.text.split("").map((unit) => {
    if (/\s/.test(unit)) return undefined;
    const character = located[next];
    next += 1;
    return character;
  });
}

/** Converts from PDF's own coordinates, which start at the bottom left and ignore the page's rotation. */
export function toPageBox([x1, y1, x2, y2]: PdfRectangle, page: PageInfo): Box {
  const [left, bottom, right, top] = page.viewRect ?? [0, 0, 0, 0];
  const scale = page.userUnit ?? 1;
  const upright = { x: x1 - left, y: top - y2, width: x2 - x1, height: y2 - y1 };
  const turned = turnClockwise(upright, page.rotation ?? 0, right - left, top - bottom);
  return {
    x: turned.x * scale,
    y: turned.y * scale,
    width: turned.width * scale,
    height: turned.height * scale,
  };
}

function turnClockwise(box: Box, degrees: 0 | 90 | 180 | 270, pageWidth: number, pageHeight: number): Box {
  const { x, y, width, height } = box;
  const fromRight = pageWidth - x - width;
  const fromBottom = pageHeight - y - height;
  switch (degrees) {
    case 0:
      return box;
    case 90:
      return { x: fromBottom, y: x, width: height, height: width };
    case 180:
      return { x: fromRight, y: fromBottom, width, height };
    case 270:
      return { x: y, y: fromRight, width: height, height: width };
  }
}

/** Text that continues on another page gets a separate entry for it. */
export function placeCharacters(characters: CharacterPlaces, pages: PageInfo[]): PlacedBoxes[] {
  const present = characters.filter((character) => character !== undefined);
  const byPage = Map.groupBy(present, (character) => character.pageIndex);
  return [...byPage].map(([pageIndex, onPage]) => {
    const page = pages[pageIndex]!;
    const lines = Map.groupBy(onPage, (character) => character.line);
    const boxes = [...lines.values()].map((line) =>
      boxAround(line.map(({ rectangle }) => toPageBox(rectangle, page))),
    );
    return { pageIndex, boxes };
  });
}
