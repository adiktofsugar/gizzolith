import type { Point } from "@feed-reader/reader-engine";
// Kept apart from the PDF engine, whose 10 MB would otherwise download too.
import { type Book, BookEngine, type BookPage } from "@feed-reader/reader-engine/book";
import { inject, injectable } from "@needle-di/core";
import { action, observable, observableRef } from "mobx";
import { ArticleArchive } from "./ArticleArchive.ts";

/** Lengths are in CSS pixels. */
export interface BookSettings {
  fontSize: number;
  margin: number;
  /** Percent of the font's own line height. */
  lineSpacing: number;
}

export interface BookScreen {
  width: number;
  height: number;
  /** Physical pixels per CSS pixel. */
  scale: number;
}

const CSS_DPI = 96;

export class BookReaderStore {
  @observable accessor pageCount = 0;
  @observable accessor pageIndex = 0;
  @observableRef accessor page: BookPage | null = null;
  @observableRef accessor settings: BookSettings = { fontSize: 18, margin: 16, lineSpacing: 100 };
  /** Pages left by following a link within the article, most recent last. */
  @observableRef accessor trail: number[] = [];

  private screen: BookScreen | null = null;

  constructor(private readonly book: Book) {}

  @action
  setScreen(screen: BookScreen): void {
    this.screen = screen;
    this.updateLayout();
  }

  @action
  changeSettings(changes: Partial<BookSettings>): void {
    this.settings = { ...this.settings, ...changes };
    this.updateLayout();
  }

  @action
  goToPage(pageIndex: number): void {
    if (pageIndex < 0 || pageIndex >= this.pageCount) return;
    this.book.goToPage(pageIndex);
    this.draw();
  }

  linkAt(point: Point): string | null {
    return this.book.linkAt(point);
  }

  @action
  followLink(address: string): void {
    const from = this.pageIndex;
    if (!this.book.followLink(address)) return;
    this.draw();
    if (this.pageIndex !== from) this.trail = [...this.trail, from];
  }

  @action
  returnFromLink(): void {
    const from = this.trail.at(-1);
    if (from === undefined) return;
    this.trail = this.trail.slice(0, -1);
    this.goToPage(from);
  }

  close(): void {
    this.book.close();
  }

  private updateLayout(): void {
    if (!this.screen) return;
    const { width, height, scale } = this.screen;
    const { fontSize, margin, lineSpacing } = this.settings;
    this.book.setLayout({
      width: Math.round(width * scale),
      height: Math.round(height * scale),
      dpi: Math.round(CSS_DPI * scale),
      fontSize: Math.round(fontSize * scale),
      margin: Math.round(margin * scale),
      lineSpacing,
    });
    // The page numbers in it no longer mean the same places.
    this.trail = [];
    this.pageCount = this.book.pageCount;
    this.draw();
  }

  private draw(): void {
    this.pageIndex = this.book.pageIndex;
    this.page = this.book.draw();
  }
}

@injectable()
export class BookReaderStoreFactory {
  private engine: Promise<BookEngine> | null = null;

  constructor(private readonly archive = inject(ArticleArchive)) {}

  async create(html: string): Promise<BookReaderStore> {
    this.engine ??= BookEngine.load();
    const [engine, contents] = await Promise.all([this.engine, this.archive.pack(html)]);
    return new BookReaderStore(engine.open(contents));
  }
}
