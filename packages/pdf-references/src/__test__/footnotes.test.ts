import { PdfFile } from "@feed-reader/reader-engine";
import { expect, test } from "vitest";
import { type FootnotePage, footnotePdf } from "../../../reader-engine/test-support/FootnotePdf.ts";
import { findFootnotes } from "../footnotes.ts";
import type { Mention } from "../references.ts";

type Pieces = FootnotePage["pieces"];

const BODY_SIZE = 10;
const NOTE_SIZE = 8;
const LEFT = 72;
const LETTER_WIDTH = 0.6;

function find(pages: FootnotePage[], pageIndex = 0): Mention[] {
  const file = new PdfFile(footnotePdf(pages));
  try {
    return findFootnotes(file, pageIndex);
  } finally {
    file.close();
  }
}

/** Body text followed by a raised marker. */
function marked(text: string, marker: string, y: number): Pieces {
  const markerX = LEFT + text.length * BODY_SIZE * LETTER_WIDTH;
  return [
    { text, x: LEFT, y },
    { text: marker, x: markerX, y: y - 4, size: 6 },
  ];
}

function note(marker: string, lines: string[], y: number, size = NOTE_SIZE): Pieces {
  const [first, ...rest] = lines;
  return [
    { text: marker, x: LEFT, y: y - 3, size: size * 0.7 },
    { text: first!, x: LEFT + 12, y, size },
    ...rest.map((text, index) => ({ text, x: LEFT, y: y + (index + 1) * size * 1.2, size })),
  ];
}

function summarize(footnotes: Mention[]): [marker: string, text: string][] {
  return footnotes.map(({ text, targets }) => [text, targets[0]!.text]);
}

test("pairs raised markers with the notes below them", () => {
  const pieces = [
    ...marked("The first claim.", "1", 100),
    ...marked("The second claim.", "2", 120),
    ...note("1", ["A note that goes", "on for two lines."], 700),
    ...note("2", ["Another note."], 720),
    { text: "17", x: 300, y: 760 },
  ];
  const footnotes = find([{ pieces }]);
  expect(summarize(footnotes)).toEqual([
    ["1", "A note that goes on for two lines."],
    ["2", "Another note."],
  ]);
  const [markerBox] = footnotes[0]!.marks[0]!.boxes;
  expect(markerBox!.x).toBeCloseTo(LEFT + 16 * BODY_SIZE * LETTER_WIDTH, 0);
});

test("ends a note at a wider gap when the text after it is the same size", () => {
  const pieces = [
    ...marked("A claim.", "1", 100),
    ...note("1", ["A note in the", "size of the text."], 300, BODY_SIZE),
    { text: "The next paragraph.", x: LEFT, y: 329 },
  ];
  expect(summarize(find([{ pieces }]))).toEqual([["1", "A note in the size of the text."]]);
});

test("links web addresses, but not file names", () => {
  const pieces = [...marked("A claim.", "1", 100), ...note("1", ["In utils.py, from www.example.com."], 700)];
  const [target] = find([{ pieces }])[0]!.targets;
  expect(target!.links).toEqual([{ start: 18, end: 33, url: "https://www.example.com" }]);
});

test("lets several authors share a symbol", () => {
  const pieces = [
    ...marked("Ann", "*", 100),
    ...marked("Bob", "*", 120),
    ...note("*", ["Equal contribution."], 700),
  ];
  expect(summarize(find([{ pieces }]))).toEqual([
    ["*", "Equal contribution."],
    ["*", "Equal contribution."],
  ]);
});

test.each<[string, Pieces]>([
  ["a repeated number", [...marked("10", "2", 100), ...marked("A claim.", "2", 120), ...note("2", ["A note."], 700)]],
  ["a number without a note", marked("x", "2", 100)],
  ["an ordinal", [...marked("The 3", "rd", 100), ...note("3", ["A note."], 700)]],
  ["notes out of order", [
    ...marked("A claim.", "1", 100),
    ...marked("A claim.", "2", 120),
    ...note("2", ["A note."], 700),
    ...note("1", ["A note."], 720),
  ]],
])("skips %s", (_description, pieces) => {
  expect(find([{ pieces }])).toEqual([]);
});

test("follows a link to a note on another page, even one whose label isn't raised", () => {
  const markerX = LEFT + 8 * BODY_SIZE * LETTER_WIDTH;
  const pages: FootnotePage[] = [
    {
      pieces: marked("A claim.", "3", 100),
      links: [{ area: [markerX - 1, 88, markerX + 5, 100], targetPage: 1, targetY: 190 }],
    },
    {
      pieces: [
        { text: "[2] An earlier note.", x: LEFT, y: 180 },
        { text: "[3] The linked note.", x: LEFT, y: 200 },
      ],
    },
  ];
  const [footnote, ...others] = find(pages);
  expect(footnote).toMatchObject({ text: "3", targets: [{ pageIndex: 1, text: "The linked note." }] });
  expect(others).toEqual([]);
});

test("ignores links to other things", () => {
  const pieces = [...marked("See figure", "3", 100), { text: "Figure 3 shows a leaf.", x: LEFT, y: 300 }];
  const links = [{ area: [130, 88, 140, 100] as [number, number, number, number], targetPage: 0, targetY: 290 }];
  expect(find([{ pieces, links }])).toEqual([]);
});

test.each([
  [["A hyphen-", "ated word."], "A hyphenated word."],
  [["https://a.example/one-", "two.html"], "https://a.example/one-two.html"],
  [["See https://beta.", "a.example/play."], "See https://beta.a.example/play."],
  [["See https://a.example.", "It explains more."], "See https://a.example. It explains more."],
])("joins the lines %j", (lines, expected) => {
  const pieces = [...marked("A claim.", "1", 100), ...note("1", lines, 700)];
  expect(summarize(find([{ pieces }]))).toEqual([["1", expected]]);
});
