import createBookModule, { type Book as NativeBook, type MainModule } from "../dist/book.mjs";
import type { Point } from "./geometry.ts";

/** Lengths are in physical pixels. */
export interface BookLayout {
  width: number;
  height: number;
  /** 96 makes one CSS pixel in the document one physical pixel. */
  dpi: number;
  fontSize: number;
  margin: number;
  /** Percent of the font's own line height. */
  lineSpacing: number;
}

export interface BookPage {
  width: number;
  height: number;
  /** RGBA, ready for ImageData. */
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

/** An open HTML or EPUB document, laid out as pages. Call `setLayout` before anything else. */
export class Book {
  readonly #native: NativeBook;
  #layout: BookLayout | null = null;

  constructor(native: NativeBook) {
    this.#native = native;
  }

  get pageCount(): number {
    return this.#native.pageCount();
  }

  get pageIndex(): number {
    return this.#native.pageIndex();
  }

  /** Stays at the same place in the text, whichever page that ends up on. */
  setLayout(layout: BookLayout): void {
    this.#native.setLayout(layout);
    this.#layout = layout;
  }

  goToPage(pageIndex: number): void {
    this.#native.goToPage(pageIndex);
  }

  draw(): BookPage {
    if (!this.#layout) throw new Error("The book has no layout yet");
    const { width, height } = this.#layout;
    return { width, height, pixels: this.#native.draw() };
  }

  /** The address of the link at a point on the current page. Links within the document start with #. */
  linkAt(point: Point): string | null {
    const address = this.#native.linkAt(Math.round(point.x), Math.round(point.y));
    return address || null;
  }

  followLink(address: string): boolean {
    return this.#native.followLink(address);
  }

  close(): void {
    this.#native.delete();
  }
}

/** KOReader's engine for HTML and EPUB. */
export class BookEngine {
  readonly #module: MainModule;

  private constructor(module: MainModule) {
    this.#module = module;
  }

  static async load(): Promise<BookEngine> {
    return new BookEngine(await createBookModule());
  }

  /** Takes an EPUB, or a zip holding an HTML page and its images. */
  open(archive: Uint8Array): Book {
    return new Book(new this.#module.Book(archive));
  }
}
