export interface ColoredWord {
  text: string;
  /** 0-255, unique to this word. */
  color: [number, number, number];
  /** The middle of the word on the page, in PDF points from the top left. */
  centerX: number;
  centerY: number;
}

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;

const FONT_SIZE = 10;
const LINE_HEIGHT = 13;
const COURIER_ADVANCE = 0.6 * FONT_SIZE;
const X_HEIGHT_MIDDLE = 0.25 * FONT_SIZE;
const TOP = 72;
const LINES_PER_COLUMN = 45;
const FIRST_PAGE_OBJECT = 5;
const WORD_LENGTHS = [5, 8, 3, 6, 9, 4, 7];

function pickColor(index: number): [number, number, number] {
  // Dark enough to count as ink, and at least 16 apart so antialiasing can't turn one into another.
  const level = (step: number) => (step % 9) * 16;
  return [level(index), level(Math.floor(index / 9)), level(Math.floor(index / 81))];
}

function wrapInPdf(content: string, pageCount: number): Uint8Array {
  const pages = Array.from({ length: pageCount }, (_, index) => ({ number: index + FIRST_PAGE_OBJECT }));
  const pageObjects = pages.map(
    ({ number }) => `${number} 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}]/Contents 3 0 R
/Resources<</Font<</F1 4 0 R>>>>>> endobj`,
  );
  const references = pages.map(({ number }) => `${number} 0 R`);
  // MuPDF rebuilds the missing cross-reference table, so none is written.
  const pdf = `%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[${references.join(" ")}]/Count ${pageCount}>> endobj
3 0 obj <</Length ${content.length}>> stream
${content}
endstream endobj
4 0 obj <</Type/Font/Subtype/Type1/BaseFont/Courier-Bold>> endobj
${pageObjects.join("\n")}
trailer <</Root 1 0 R>>`;
  return new TextEncoder().encode(pdf);
}

/**
 * A page of text in which every word has its own color, so a position can be checked by looking at it.
 * Every page is the same.
 */
export class ColoredWordsPdf {
  readonly pdf: Uint8Array;
  readonly words: ColoredWord[] = [];

  constructor(columnLefts: number[], columnWidth: number, pageCount = 1) {
    const { words } = this;
    const commands: string[] = [];

    for (const left of columnLefts) {
      for (let line = 0; line < LINES_PER_COLUMN; line += 1) {
        const baseline = TOP + line * LINE_HEIGHT;
        let x = left;
        while (true) {
          const length = WORD_LENGTHS[words.length % WORD_LENGTHS.length]!;
          const width = length * COURIER_ADVANCE;
          if (x + width > left + columnWidth) break;

          const text = "mnaeowxs".repeat(2).slice(words.length % 5, (words.length % 5) + length);
          const color = pickColor(words.length);
          const fill = color.map((level) => (level / 255).toFixed(4)).join(" ");
          commands.push(`${fill} rg BT /F1 ${FONT_SIZE} Tf ${x} ${PAGE_HEIGHT - baseline} Td (${text}) Tj ET`);
          words.push({ text, color, centerX: x + width / 2, centerY: baseline - X_HEIGHT_MIDDLE });
          x += width + COURIER_ADVANCE;
        }
      }
    }
    this.pdf = wrapInPdf(commands.join("\n"), pageCount);
  }
}
