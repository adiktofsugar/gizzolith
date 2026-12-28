import * as mupdf from "mupdf";
import type { Box } from "./geometry.ts";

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

const WHITE = 255;

export class PdfFile {
  readonly #document: mupdf.Document;

  constructor(contents: Uint8Array) {
    this.#document = mupdf.Document.openDocument(contents, "application/pdf");
  }

  get pageCount(): number {
    return this.#document.countPages();
  }

  pageBox(pageIndex: number): Box {
    return this.#withPage(pageIndex, (page) => {
      const [left, top, right, bottom] = page.getBounds();
      return { x: left, y: top, width: right - left, height: bottom - top };
    });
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
