import { expect, test } from "vitest";
import type { StructuredDocumentText } from "../../vendor/document-worker/structured-document-text/schema.d.ts";
import { HEADER_LAST_IS_SOFT_HYPHEN } from "../../vendor/document-worker/structured-document-text/src/pdf/constants.js";
import type { PdfReferences } from "../references.ts";
import { readReferences } from "../structured-text-references.ts";

const PAGE = { viewRect: [0, 0, 600, 800] };
const LETTER_WIDTH = 5;
const LINE_HEIGHT = 10;

interface Style {
  refs?: number[][];
  target?: { url: string };
  style?: { sup: boolean };
}

interface Place {
  x: number;
  /** The bottom of the line, from the bottom of the page. */
  y: number;
  hidesHyphen?: boolean;
}

/** Text whose letters are all the same width. Each line starts at its own place. */
function text(lines: [string, Place][], options: Style = {}) {
  const runs = lines.map(([line, { x, y, hidesHyphen }]) => {
    const letters = line.split("");
    const widths = letters.flatMap((letter, index) => {
      if (letter === " ") return [];
      return [letters[index - 1] === " " ? [LETTER_WIDTH, LETTER_WIDTH] : LETTER_WIDTH];
    });
    if (hidesHyphen) widths.push(LETTER_WIDTH);
    const header = hidesHyphen ? HEADER_LAST_IS_SOFT_HYPHEN : 0;
    return [header, 0, x, y, x + line.length * LETTER_WIDTH, y + LINE_HEIGHT, ...widths];
  });
  const joined = lines.map(([line, { hidesHyphen }], index) =>
    hidesHyphen || index === lines.length - 1 ? line : `${line} `,
  );
  return { text: joined.join(""), anchor: { textMap: JSON.stringify(runs) }, ...options };
}

function block(type: string, content: object[], options: object = {}) {
  return { type, content, anchor: { pageRects: [[0, 50, 100, 250, 120]] }, ...options };
}

function entry(contents: string) {
  return block("listitem", [text([[contents, { x: 50, y: 100 }]])], { reference: true });
}

function read(content: object[], page: object = PAGE): PdfReferences {
  return readReferences({ catalog: { pages: [page] }, content } as unknown as StructuredDocumentText);
}

const LINE = { x: 50, y: 700 };
const ENTRIES = block("list", [entry("[1] Ada."), entry("[2] Bob."), entry("[3] Cy."), entry("[4] Di.")]);

/** What each mark opens, with everything that can be stepped through from it. */
function summarize({ mentions }: PdfReferences): [labels: string, opens: string[]][] {
  return mentions.map(({ marks, targets }) => [
    targets.map(({ label }) => label).join(),
    marks.map(({ targetIndex }) => targets[targetIndex]!.text),
  ]);
}

test("reads a citation, and where it is on the page", () => {
  const { mentions } = read([block("paragraph", [text([["[2]", LINE]], { refs: [[1, 1]] })]), ENTRIES]);
  expect(mentions).toEqual([
    {
      kind: "citation",
      text: "[2]",
      marks: [{ pageIndex: 0, boxes: [{ x: 50, y: 90, width: 15, height: 10 }], targetIndex: 0 }],
      targets: [
        { label: "2", text: "Bob.", links: [], pageIndex: 0, box: { x: 50, y: 680, width: 200, height: 20 } },
      ],
    },
  ]);
});

test("gives each number in a list its own mark", () => {
  const list = text([["[1, 3]", LINE]], { refs: [[1, 0], [1, 2]] });
  const references = read([block("paragraph", [list]), ENTRIES]);
  expect(summarize(references)).toEqual([["1,3", ["Ada.", "Cy."]]]);
  expect(references.mentions[0]!.marks[1]!.boxes).toEqual([{ x: 70, y: 90, width: 5, height: 10 }]);
});

test("gives a range one mark, which opens its first entry", () => {
  const range = text([["[1-3]", LINE]], { refs: [[1, 0], [1, 1], [1, 2]] });
  expect(summarize(read([block("paragraph", [range]), ENTRIES]))).toEqual([["1,2,3", ["Ada."]]]);
});

test.each([
  [", ", "1,4"],
  ["–", "1,2,3,4"],
])("joins citations separated by %j", (separator, labels) => {
  const paragraph = block("paragraph", [
    text([["[1]", LINE]], { refs: [[1, 0]] }),
    text([[separator, { x: 65, y: 700 }]]),
    text([["[4]", { x: 80, y: 700 }]], { refs: [[1, 3]] }),
  ]);
  expect(summarize(read([paragraph, ENTRIES]))).toEqual([[labels, ["Ada.", "Di."]]]);
});

test("keeps citations with words between them apart", () => {
  const paragraph = block("paragraph", [
    text([["[1]", LINE]], { refs: [[1, 0]] }),
    text([[" and later ", { x: 65, y: 700 }]]),
    text([["[4]", { x: 120, y: 700 }]], { refs: [[1, 3]] }),
  ]);
  expect(summarize(read([paragraph, ENTRIES]))).toHaveLength(2);
});

test("recognizes footnotes and captions, and leaves out links to sections", () => {
  const paragraph = block("paragraph", [
    text([["1", LINE]], { refs: [[1]], style: { sup: true } }),
    text([["Fig. 2", LINE]], { refs: [[2]] }),
    text([["3", LINE]], { refs: [[3]] }),
  ]);
  const { mentions } = read([
    paragraph,
    block("paragraph", [text([["1 A note.", LINE]])]),
    block("caption", [text([["Figure 2: A leaf.", LINE]])]),
    block("heading", [text([["3 Methods", LINE]])]),
  ]);
  expect(mentions.map(({ kind, targets: [target] }) => [kind, target!.label, target!.text])).toEqual([
    ["footnote", "1", "A note."],
    ["figure", "Figure 2", "A leaf."],
  ]);
});

test.each([
  ["rotated", { viewRect: [0, 0, 600, 800], rotation: 90 }, { x: 700, y: 50, width: 10, height: 15 }],
  ["upside down", { viewRect: [0, 0, 600, 800], rotation: 180 }, { x: 535, y: 700, width: 15, height: 10 }],
  ["cropped", { viewRect: [20, 30, 580, 750] }, { x: 30, y: 40, width: 15, height: 10 }],
  ["scaled", { viewRect: [0, 0, 600, 800], userUnit: 2 }, { x: 100, y: 180, width: 30, height: 20 }],
])("finds the place on a %s page", (_description, page, box) => {
  const { mentions } = read([block("paragraph", [text([["[2]", LINE]], { refs: [[1, 1]] })]), ENTRIES], page);
  expect(mentions[0]!.marks[0]!.boxes).toEqual([box]);
});

test.each<[string, string, string | undefined]>([
  ["https://a.example/one/", "two/three.html, 2025.", "https://a.example/one/two/three.html"],
  ["https://a.example/one", "/two.", "https://a.example/one/two"],
  ["https://a.example/one.html", "Accessed in May.", "https://a.example/one.html"],
  // Either could be true: the address goes on, or a word follows it.
  ["https://a.example/one/", "accessed in May.", undefined],
])("decides whether %s goes on with %j on the next line", (address, nextLine, expected) => {
  const link = text([[address, LINE]], { target: { url: address } });
  const following = { ...text([[nextLine, { x: 50, y: 688 }]]) };
  following.text = ` ${following.text}`;
  const urls = read([block("paragraph", [link, following])]).webLinks.map(({ url }) => url);
  expect(new Set(urls)).toEqual(new Set(expected ? [expected] : []));
});

test("keeps a hyphen that ends a line in an address, and links it in an entry's text", () => {
  const address = "https://a.example/onetwo";
  const link = text(
    [
      ["https://a.example/one", { x: 74, y: 100, hidesHyphen: true }],
      ["two", { x: 50, y: 88 }],
    ],
    { target: { url: address } },
  );
  const cited = block("listitem", [text([["[1] ", { x: 50, y: 100 }]]), link], { reference: true });
  const { mentions } = read([block("paragraph", [text([["[1]", LINE]], { refs: [[1]] })]), cited]);
  expect(mentions[0]!.targets[0]).toMatchObject({
    text: "https://a.example/one-two",
    links: [{ start: 0, end: 25, url: "https://a.example/one-two" }],
  });
});
