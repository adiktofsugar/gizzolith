import {
  type Box,
  centerOf,
  DEFAULT_REFLOW_SETTINGS,
  findFootnotes,
  type FootnoteText,
  type PageImage,
  type PageWord,
  PdfFile,
  type PdfFootnote,
  type Point,
  ReflowEngine,
  type ReflowedPage,
  type ReflowSettings,
  type Screen,
  sourceZoom,
  squaredDistanceToBox,
} from "@feed-reader/reader-engine";
import { injectable } from "@needle-di/core";
import { action, observable, observableRef, runInAction } from "mobx";

/** A place in the document that stays the same however the text is laid out. */
export interface PdfPlace {
  pageIndex: number;
  /** In PDF points on the original page. */
  point: Point;
}

interface PlacedFootnote {
  footnote: PdfFootnote;
  /** Where the marker is, in pixels of the reflowed page. */
  box: Box;
}

interface OriginalPage {
  pageIndex: number;
  image: PageImage;
  /** What to point out, in PDF points. */
  highlight: Box;
  /** What's highlighted. Empty when the PDF has no text there, as in a scan without a text layer. */
  description: string;
}

/** Scans often have word boxes tall enough to overlap the next line, so several can contain the point. */
function wordAt(words: PageWord[], point: Point): PageWord | undefined {
  const containing = words.filter((word) => squaredDistanceToBox(word.box, point) === 0);
  const distanceToCenter = (word: PageWord) => {
    const center = centerOf(word.box);
    return Math.hypot(center.x - point.x, center.y - point.y);
  };
  const nearestFirst = containing.sort((a, b) => distanceToCenter(a) - distanceToCenter(b));
  return nearestFirst[0];
}

function letBrowserCatchUp(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

export class PdfReaderStore {
  readonly pageCount: number;
  /** Only pages that are shown, since each one's pixels can take tens of megabytes. */
  readonly pages = observable.map<number, ReflowedPage>(undefined, { deep: false });
  readonly failedPages = observable.set<number>();
  @observableRef accessor settings: ReflowSettings = DEFAULT_REFLOW_SETTINGS;
  @observableRef accessor original: OriginalPage | null = null;

  /** Kept for every page drawn so far, since new settings only change where they appear. */
  readonly #footnotes = new Map<number, PdfFootnote[]>();
  readonly #shownPages = new Set<number>();
  /** Height divided by width, kept after a page is hidden so its space doesn't change. */
  readonly #pageShapes = new Map<number, number>();
  #screen: Screen | null = null;
  #isDrawing = false;
  #isClosed = false;

  constructor(
    private readonly engine: ReflowEngine,
    private readonly file: PdfFile,
  ) {
    this.pageCount = file.pageCount;
  }

  /** A blank page is normal in a sound file, but probably lost content in a repaired one. */
  isPageLost(pageIndex: number): boolean {
    return this.#pageShapes.get(pageIndex) === 0 && this.file.wasRepaired;
  }

  close(): void {
    this.#isClosed = true;
    this.file.close();
  }

  @action
  setScreen(screen: Screen): void {
    this.#screen = screen;
    this.#startOver();
  }

  @action
  changeSettings(changes: Partial<ReflowSettings>): void {
    this.settings = { ...this.settings, ...changes };
    this.#startOver();
  }

  /** Height divided by width. A guess until the page has been drawn once. */
  pageShape(pageIndex: number): number {
    const known = this.#pageShapes.get(pageIndex);
    if (known !== undefined) return known;
    const [firstDrawn] = this.#pageShapes.values();
    if (firstDrawn) return firstDrawn;
    const { width, height } = this.file.pageBox(pageIndex);
    return height / width;
  }

  showPage(pageIndex: number): void {
    this.#shownPages.add(pageIndex);
    void this.#drawShownPages();
  }

  @action
  hidePage(pageIndex: number): void {
    this.#shownPages.delete(pageIndex);
    this.pages.delete(pageIndex);
  }

  /** Empty until the page is drawn. */
  footnotesOn(pageIndex: number): PlacedFootnote[] {
    const positions = this.pages.get(pageIndex)?.positions;
    if (!positions) return [];
    const footnotes = this.#footnotes.get(pageIndex) ?? [];
    return footnotes.flatMap((footnote) => {
      const box = positions.boxToReflowed(footnote.markerBox);
      return box ? [{ footnote, box }] : [];
    });
  }

  /** `point` is in pixels of the reflowed page, and `imageWidth` in physical pixels. */
  @action
  openOriginal(pageIndex: number, point: Point, imageWidth: number): void {
    const positions = this.pages.get(pageIndex)?.positions;
    const piece = positions?.pieceAt("reflowed", point);
    const place = positions?.toOriginal(point);
    if (!piece || !place) return;

    const word = wordAt(this.file.pageWords(pageIndex), place);
    this.#showOriginal(pageIndex, word?.box ?? piece.original, word?.text ?? "", imageWidth);
  }

  @action
  openOriginalNote(marker: string, note: FootnoteText, imageWidth: number): void {
    this.#showOriginal(note.pageIndex, note.box, `Footnote ${marker}`, imageWidth);
  }

  @action
  closeOriginal(): void {
    this.original = null;
  }

  #showOriginal(pageIndex: number, highlight: Box, description: string, imageWidth: number): void {
    const page = this.file.pageBox(pageIndex);
    const image = this.file.renderPage(pageIndex, page, imageWidth / page.width);
    this.original = { pageIndex, image, highlight, description };
  }

  /** The page is still readable without them, so a failure only costs its footnotes. */
  #findFootnotes(pageIndex: number): void {
    if (this.#footnotes.has(pageIndex)) return;
    let footnotes: PdfFootnote[] = [];
    try {
      footnotes = findFootnotes(this.file, pageIndex);
    } catch (error) {
      console.error(`Could not find footnotes on PDF page ${pageIndex + 1}`, error);
    }
    this.#footnotes.set(pageIndex, footnotes);
  }

  #startOver(): void {
    this.pages.clear();
    this.failedPages.clear();
    this.#pageShapes.clear();
    void this.#drawShownPages();
  }

  #nextPage(): number | undefined {
    return [...this.#shownPages].find((pageIndex) => !this.pages.has(pageIndex) && !this.failedPages.has(pageIndex));
  }

  async #drawShownPages(): Promise<void> {
    if (this.#isDrawing) return;
    this.#isDrawing = true;
    while (true) {
      await letBrowserCatchUp();
      // Everything may have changed while waiting, so nothing is carried over from before it.
      const pageIndex = this.#nextPage();
      const screen = this.#screen;
      if (this.#isClosed || !screen || pageIndex === undefined) break;
      this.#draw(pageIndex, screen);
    }
    this.#isDrawing = false;
  }

  #draw(pageIndex: number, screen: Screen): void {
    runInAction(() => {
      try {
        const area = this.file.pageBox(pageIndex);
        const source = this.file.renderPage(pageIndex, area, sourceZoom(area, this.settings, screen));
        const page = this.engine.reflow(source, this.settings, screen);
        this.#findFootnotes(pageIndex);
        this.#pageShapes.set(pageIndex, page.height / page.width);
        this.pages.set(pageIndex, page);
      } catch (error) {
        // One damaged page shouldn't stop the rest from showing.
        console.error(`Could not draw PDF page ${pageIndex + 1}`, error);
        this.failedPages.add(pageIndex);
      }
    });
  }
}

@injectable()
export class PdfReaderStoreFactory {
  #engine: Promise<ReflowEngine> | null = null;

  async create(contents: Uint8Array): Promise<PdfReaderStore> {
    this.#engine ??= ReflowEngine.load();
    const engine = await this.#engine;
    return new PdfReaderStore(engine, new PdfFile(contents));
  }
}
