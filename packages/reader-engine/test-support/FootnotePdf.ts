interface TextPiece {
  text: string;
  x: number;
  /** Baseline, in PDF points from the top. */
  y: number;
  size?: number;
}

interface LinkArea {
  /** Left, top, right and bottom, in PDF points from the page's top left. */
  area: [number, number, number, number];
  targetPage: number;
  targetY: number;
}

export interface FootnotePage {
  pieces: TextPiece[];
  links?: LinkArea[];
}

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const BODY_SIZE = 10;
const FONT_OBJECT = 3;
const FIRST_PAGE_OBJECT = 4;
const OBJECTS_PER_PAGE = 2;

function pageObject(pageIndex: number): number {
  return FIRST_PAGE_OBJECT + pageIndex * OBJECTS_PER_PAGE;
}

function drawPiece({ text, x, y, size = BODY_SIZE }: TextPiece): string {
  const escaped = text.replace(/[()\\]/g, "\\$&");
  return `BT /F1 ${size} Tf ${x} ${PAGE_HEIGHT - y} Td (${escaped}) Tj ET`;
}

function writeLink({ area: [left, top, right, bottom], targetPage, targetY }: LinkArea): string {
  const rectangle = [left, PAGE_HEIGHT - bottom, right, PAGE_HEIGHT - top].join(" ");
  const destination = `[${pageObject(targetPage)} 0 R /XYZ 72 ${PAGE_HEIGHT - targetY} null]`;
  return `<</Type/Annot/Subtype/Link/Rect[${rectangle}]/Dest${destination}>>`;
}

/**
 * Makes a PDF with text at exact places, which a footnote's raised markers depend on. Courier's letters are all the same
 * width, so places are easy to work out, but Zotero's worker takes a page of it for code.
 */
export function footnotePdf(pages: FootnotePage[], font: "Courier" | "Times-Roman" = "Courier"): Uint8Array {
  const objects = pages.map(({ pieces, links = [] }, pageIndex) => {
    const number = pageObject(pageIndex);
    const content = pieces.map(drawPiece).join("\n");
    return `${number} 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}]/Contents ${number + 1} 0 R
/Annots[${links.map(writeLink).join("")}]/Resources<</Font<</F1 ${FONT_OBJECT} 0 R>>>>>> endobj
${number + 1} 0 obj <</Length ${content.length}>> stream
${content}
endstream endobj`;
  });
  const references = pages.map((_, pageIndex) => `${pageObject(pageIndex)} 0 R`);
  // MuPDF rebuilds the missing cross-reference table, so none is written.
  const pdf = `%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[${references.join(" ")}]/Count ${pages.length}>> endobj
${FONT_OBJECT} 0 obj <</Type/Font/Subtype/Type1/BaseFont/${font}>> endobj
${objects.join("\n")}
trailer <</Root 1 0 R>>`;
  return new TextEncoder().encode(pdf);
}
