import * as mupdf from "mupdf";
import { type Box, boxAround, type Point } from "./geometry.ts";

export interface PageImage {
  /** RGB, three bytes per pixel. */
  pixels: Uint8Array;
  width: number;
  height: number;
  /** Pixels per PDF point. */
  zoom: number;
  /** PDF points at the image's top left corner. */
  originX: number;
  originY: number;
}

export interface PageWord {
  text: string;
  box: Box;
}

export interface TextCharacter {
  text: string;
  /** In PDF points, like every measurement here. */
  size: number;
  baseline: number;
  box: Box;
}

export interface TextLine {
  characters: TextCharacter[];
  /** Where the largest text sits, ignoring raised and lowered characters. */
  baseline: number;
  box: Box;
}

/** A link to another place in the same document. */
export interface PageLink {
  box: Box;
  target: { pageIndex: number; point: Point };
}

const WHITE = 255;

function toBox([left, top, right, bottom]: mupdf.Rect): Box {
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function quadToBox(quad: mupdf.Quad): Box {
  const xs = [quad[0], quad[2], quad[4], quad[6]];
  const ys = [quad[1], quad[3], quad[5], quad[7]];
  return toBox([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
}

function toLine(characters: TextCharacter[]): TextLine {
  // Spaces can sit on a baseline of their own.
  const printed = characters.filter((character) => character.text.trim() !== "");
  const [first] = printed.length > 0 ? printed : characters;
  const largest = printed.reduce((best, character) => (character.size > best.size ? character : best), first!);
  return { characters, baseline: largest.baseline, box: boxAround(characters.map((character) => character.box)) };
}

export class PdfFile {
  readonly pageCount: number;
  readonly #document: mupdf.Document;

  /** Throws an error that can be shown to the reader when the PDF can't be used. */
  constructor(contents: Uint8Array) {
    let document: mupdf.Document | undefined;
    let isLocked: boolean;
    let pageCount: number;
    try {
      document = mupdf.Document.openDocument(contents, "application/pdf");
      isLocked = document.needsPassword();
      // Some damage only comes to light here.
      pageCount = isLocked ? 0 : document.countPages();
    } catch (cause) {
      document?.destroy();
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new Error(`The file is damaged or incomplete: ${reason}`, { cause });
    }
    if (isLocked || pageCount === 0) {
      document.destroy();
      throw new Error(isLocked ? "The file is protected by a password" : "The file has no pages");
    }
    this.#document = document;
    this.pageCount = pageCount;
  }

  /** MuPDF recovers what it can from a damaged file, and leaves pages blank where it can't. */
  get wasRepaired(): boolean {
    return this.#document.asPDF()?.wasRepaired() ?? false;
  }

  pageBox(pageIndex: number): Box {
    return this.#withPage(pageIndex, (page) => toBox(page.getBounds()));
  }

  renderPage(pageIndex: number, area: Box, zoom: number): PageImage {
    return this.#withPage(pageIndex, (page) => {
      const left = Math.floor(area.x * zoom);
      const top = Math.floor(area.y * zoom);
      const right = Math.ceil((area.x + area.width) * zoom);
      const bottom = Math.ceil((area.y + area.height) * zoom);
      const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [left, top, right, bottom], false);
      const device = new mupdf.DrawDevice(mupdf.Matrix.scale(zoom, zoom), pixmap);
      try {
        pixmap.clear(WHITE);
        page.run(device, mupdf.Matrix.identity);
        device.close();
        return {
          // getPixels is a view into MuPDF's memory, which is freed below.
          pixels: new Uint8Array(pixmap.getPixels()),
          width: right - left,
          height: bottom - top,
          zoom,
          originX: left / zoom,
          originY: top / zoom,
        };
      } finally {
        device.destroy();
        pixmap.destroy();
      }
    });
  }

  /** The words in the PDF's own text layer; empty for a scan without one. */
  pageWords(pageIndex: number): PageWord[] {
    return this.#withPage(pageIndex, (page) => {
      const words: PageWord[] = [];
      let text = "";
      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;

      const finishWord = () => {
        if (text) words.push({ text, box: { x: left, y: top, width: right - left, height: bottom - top } });
        text = "";
        left = top = Infinity;
        right = bottom = -Infinity;
      };

      const structuredText = page.toStructuredText("preserve-whitespace");
      structuredText.walk({
        onChar(character, _origin, _font, _size, quad) {
          if (character.trim() === "") {
            finishWord();
            return;
          }
          text += character;
          const xs = [quad[0], quad[2], quad[4], quad[6]];
          const ys = [quad[1], quad[3], quad[5], quad[7]];
          left = Math.min(left, ...xs);
          right = Math.max(right, ...xs);
          top = Math.min(top, ...ys);
          bottom = Math.max(bottom, ...ys);
        },
        endLine: finishWord,
      });
      structuredText.destroy();
      return words;
    });
  }

  /** Empty for a scan without a text layer. */
  pageLines(pageIndex: number): TextLine[] {
    return this.#withPage(pageIndex, (page) => {
      const lines: TextLine[] = [];
      let characters: TextCharacter[] = [];
      const structuredText = page.toStructuredText("preserve-whitespace");
      structuredText.walk({
        onChar(text, [, baseline], _font, size, quad) {
          characters.push({ text, size, baseline, box: quadToBox(quad) });
        },
        endLine() {
          if (characters.length > 0) lines.push(toLine(characters));
          characters = [];
        },
      });
      structuredText.destroy();
      return lines;
    });
  }

  pageLinks(pageIndex: number): PageLink[] {
    return this.#withPage(pageIndex, (page) => {
      const internalLinks = page.getLinks().filter((link) => !link.isExternal());
      return internalLinks.map((link) => {
        const { page: targetPage, x, y } = this.#document.resolveLinkDestination(link);
        return { box: toBox(link.getBounds()), target: { pageIndex: targetPage, point: { x, y } } };
      });
    });
  }

  close(): void {
    this.#document.destroy();
  }

  #withPage<Result>(pageIndex: number, read: (page: mupdf.Page) => Result): Result {
    const page = this.#document.loadPage(pageIndex);
    try {
      return read(page);
    } finally {
      page.destroy();
    }
  }
}
