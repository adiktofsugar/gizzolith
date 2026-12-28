import { HTTP_FETCHER } from "@feed-reader/core";
import {
  type Box,
  centerOf,
  DEFAULT_REFLOW_SETTINGS,
  type PageImage,
  type PageWord,
  PdfFile,
  type Piece,
  type Point,
  ReflowEngine,
  type ReflowedPage,
  type ReflowSettings,
  type Screen,
  sourceZoom,
  squaredDistanceToBox,
} from "@feed-reader/reader-engine";
import { inject, injectable } from "@needle-di/core";
import { action, observable, observableRef, runInAction } from "mobx";

/** Percentages of the page to keep. */
interface Crop {
  horizontal: [number, number];
  vertical: [number, number];
}

interface TrialResult {
  original: PageImage;
  reflowed: ReflowedPage;
  words: PageWord[];
  renderMilliseconds: number;
  reflowMilliseconds: number;
}

interface TappedPlace extends Piece {
  /** Empty when the PDF has no text there, as in a scan without a text layer. */
  text: string;
}

const HTTP_OK = 200;

function cropBox(page: Box, crop: Crop): Box {
  const [left, right] = crop.horizontal;
  const [top, bottom] = crop.vertical;
  return {
    x: page.x + (page.width * left) / 100,
    y: page.y + (page.height * top) / 100,
    width: (page.width * (right - left)) / 100,
    height: (page.height * (bottom - top)) / 100,
  };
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

@injectable()
export class ReaderTrial {
  @observable accessor pageCount = 0;
  @observable accessor pageIndex = 0;
  @observableRef accessor settings: ReflowSettings = DEFAULT_REFLOW_SETTINGS;
  @observableRef accessor crop: Crop = { horizontal: [0, 100], vertical: [0, 100] };
  @observableRef accessor result: TrialResult | null = null;
  @observableRef accessor tapped: TappedPlace | null = null;

  #file: PdfFile | null = null;
  #engine: ReflowEngine | null = null;
  #screen: Screen | null = null;

  constructor(private readonly http = inject(HTTP_FETCHER)) {}

  async openAddress(address: string): Promise<void> {
    const response = await this.http.get(address);
    if (response.status !== HTTP_OK) throw new Error(`The site answered with HTTP ${response.status}`);
    await this.open(response.body);
  }

  async open(contents: Uint8Array): Promise<void> {
    this.#engine ??= await ReflowEngine.load();
    const file = new PdfFile(contents);
    this.#file?.close();
    this.#file = file;
    runInAction(() => {
      this.pageCount = file.pageCount;
      this.pageIndex = 0;
      this.#update();
    });
  }

  @action
  setScreen(screen: Screen): void {
    this.#screen = screen;
    this.#update();
  }

  @action
  goToPage(pageIndex: number): void {
    this.pageIndex = Math.min(Math.max(pageIndex, 0), this.pageCount - 1);
    this.#update();
  }

  @action
  changeSettings(changes: Partial<ReflowSettings>): void {
    this.settings = { ...this.settings, ...changes };
    this.#update();
  }

  @action
  changeCrop(changes: Partial<Crop>): void {
    this.crop = { ...this.crop, ...changes };
    this.#update();
  }

  @action
  tap(side: keyof Piece, point: Point): void {
    if (!this.result) return;
    const { positions } = this.result.reflowed;
    const piece = positions.pieceAt(side, point);
    const original = side === "original" ? point : positions.toOriginal(point);
    if (!piece || !original) return;

    const word = wordAt(this.result.words, original);
    const wordOnReflowed = word && positions.boxToReflowed(word.box);
    this.tapped = wordOnReflowed
      ? { text: word.text, original: word.box, reflowed: wordOnReflowed }
      : { ...piece, text: "" };
  }

  #update(): void {
    const file = this.#file;
    const engine = this.#engine;
    const screen = this.#screen;
    if (!file || !engine || !screen) return;

    const page = file.pageBox(this.pageIndex);
    const area = cropBox(page, this.crop);
    const renderStart = performance.now();
    const source = file.renderPage(this.pageIndex, area, sourceZoom(area, this.settings, screen));
    const reflowStart = performance.now();
    const reflowed = engine.reflow(source, this.settings, screen);
    const reflowEnd = performance.now();

    this.tapped = null;
    this.result = {
      original: file.renderPage(this.pageIndex, page, screen.width / page.width),
      reflowed,
      words: file.pageWords(this.pageIndex),
      renderMilliseconds: reflowStart - renderStart,
      reflowMilliseconds: reflowEnd - reflowStart,
    };
  }
}
