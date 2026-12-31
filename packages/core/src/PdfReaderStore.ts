import {
  findFootnotes,
  type Mention,
  overlapsAnyMark,
  type PdfReferences,
  readReferences,
  type ReferenceTarget,
  type WebLink,
} from "@feed-reader/pdf-references";
import {
  type Box,
  centerOf,
  DEFAULT_REFLOW_SETTINGS,
  type PageImage,
  type PageWord,
  PdfFile,
  type Point,
  ReflowEngine,
  type ReflowedPage,
  type ReflowSettings,
  type Screen,
  sourceZoom,
  squaredDistanceToBox,
} from "@feed-reader/reader-engine";
import { inject, injectable } from "@needle-di/core";
import { action, flow, flowResult, observable, observableRef } from "mobx";
import { DocumentWorkers } from "./DocumentWorkers.ts";
import { letBrowserCatchUp } from "./let-browser-catch-up.ts";
import { mobxFlow } from "./mobx-flow.ts";

/** A place in the document that stays the same however the text is laid out. */
export interface PdfPlace {
  pageIndex: number;
  /** In PDF points on the original page. */
  point: Point;
}

/** Finds what a whole document refers to, which can take seconds. */
export interface ReferenceFinder {
  find(): Promise<PdfReferences>;
  cancel(): void;
}

interface PlacedMark {
  mention: Mention;
  targetIndex: number;
  /** In pixels of the reflowed page. Several when it's split between lines. */
  boxes: Box[];
}

interface PlacedWebLink {
  url: string;
  boxes: Box[];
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

export class PdfReaderStore {
  readonly pageCount: number;
  /** Only pages that are shown, since each one's pixels can take tens of megabytes. */
  readonly pages = observable.map<number, ReflowedPage>(undefined, { deep: false });
  readonly failedPages = observable.set<number>();
  @observableRef accessor settings: ReflowSettings = DEFAULT_REFLOW_SETTINGS;
  @observableRef accessor original: OriginalPage | null = null;

  @observableRef private accessor references: PdfReferences = { mentions: [], webLinks: [] };

  /** Kept for every page drawn so far, since new settings only change where they appear. */
  readonly #footnotes = new Map<number, Mention[]>();
  readonly #shownPages = new Set<number>();
  /** Height divided by width, kept after a page is hidden so its space doesn't change. */
  readonly #pageShapes = new Map<number, number>();
  #screen: Screen | null = null;
  #isDrawing = false;
  #isClosed = false;

  constructor(
    private readonly engine: ReflowEngine,
    private readonly file: PdfFile,
    private readonly finder: ReferenceFinder,
  ) {
    this.pageCount = file.pageCount;
    void flowResult(this.loadReferences());
  }

  /** A blank page is normal in a sound file, but probably lost content in a repaired one. */
  isPageLost(pageIndex: number): boolean {
    return this.#pageShapes.get(pageIndex) === 0 && this.file.wasRepaired;
  }

  close(): void {
    this.#isClosed = true;
    this.finder.cancel();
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
    void flowResult(this.drawShownPages());
  }

  @action
  hidePage(pageIndex: number): void {
    this.#shownPages.delete(pageIndex);
    this.pages.delete(pageIndex);
  }

  /** Empty until the page is drawn. Footnotes come first, and the rest once the whole document has been read. */
  marksOn(pageIndex: number): PlacedMark[] {
    const { mentions } = this.references;
    const missed = (this.#footnotes.get(pageIndex) ?? []).filter((footnote) => !overlapsAnyMark(footnote, mentions));
    return [...mentions, ...missed].flatMap((mention) =>
      mention.marks
        .filter((mark) => mark.pageIndex === pageIndex)
        .map(({ boxes, targetIndex }) => ({ mention, targetIndex, boxes: this.#placeBoxes(pageIndex, boxes) })),
    );
  }

  webLinksOn(pageIndex: number): PlacedWebLink[] {
    const onPage = this.references.webLinks.filter((link: WebLink) => link.pageIndex === pageIndex);
    return onPage.map(({ url, boxes }) => ({ url, boxes: this.#placeBoxes(pageIndex, boxes) }));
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
  openOriginalTarget(target: ReferenceTarget, description: string, imageWidth: number): void {
    this.#showOriginal(target.pageIndex, target.box, description, imageWidth);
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

  #placeBoxes(pageIndex: number, boxes: Box[]): Box[] {
    const positions = this.pages.get(pageIndex)?.positions;
    return positions ? boxes.flatMap((box) => positions.boxToReflowed(box)) : [];
  }

  /** The document is still readable without them, so a failure only costs its references. */
  @flow private *loadReferences() {
    try {
      const references = yield* mobxFlow(this.finder.find());
      if (!this.#isClosed) this.references = references;
    } catch (error) {
      if (!this.#isClosed) console.error("Could not find the PDF's references", error);
    }
  }

  /** The page is still readable without them, so a failure only costs its footnotes. */
  #findFootnotes(pageIndex: number): void {
    if (this.#footnotes.has(pageIndex)) return;
    let footnotes: Mention[] = [];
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
    void flowResult(this.drawShownPages());
  }

  #nextPage(): number | undefined {
    return [...this.#shownPages].find((pageIndex) => !this.pages.has(pageIndex) && !this.failedPages.has(pageIndex));
  }

  @flow private *drawShownPages() {
    if (this.#isDrawing) return;
    this.#isDrawing = true;
    try {
      while (true) {
        yield* mobxFlow(letBrowserCatchUp());
        // Everything may have changed while waiting, so nothing is carried over from before it.
        const pageIndex = this.#nextPage();
        const screen = this.#screen;
        if (this.#isClosed || !screen || pageIndex === undefined) return;
        this.#draw(pageIndex, screen);
      }
    } finally {
      this.#isDrawing = false;
    }
  }

  #draw(pageIndex: number, screen: Screen): void {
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
  }
}

@injectable()
export class PdfReaderStoreFactory {
  #engine: Promise<ReflowEngine> | null = null;

  constructor(private readonly workers = inject(DocumentWorkers)) {}

  async create(contents: Uint8Array): Promise<PdfReaderStore> {
    this.#engine ??= ReflowEngine.load();
    const engine = await this.#engine;
    const file = new PdfFile(contents);
    const starting = this.workers.start();
    return new PdfReaderStore(engine, file, {
      find: async () => readReferences(await (await starting).readStructuredText(contents)),
      // A failure to start is reported by `find`.
      cancel: () => void starting.then((worker) => worker.cancel(), () => {}),
    });
  }
}
