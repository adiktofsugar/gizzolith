import type { DisplayStore } from "@feed-reader/core";
import { reaction } from "mobx";

const SETTLE_MS = 500;
/** What can lead to scrolling. Clicks are included for the scrollbar. */
const INPUT_EVENTS = ["wheel", "touchmove", "keydown", "pointerdown"];

/** How a kind of article relates scrolling to a fraction of it, from 0 to 1. */
export interface ArticleScale {
  /** How much of the article has come up past the bottom of the window. */
  measure: (article: HTMLElement) => number;
  /** The scroll position where `measure` would give this fraction. It can be out of range. */
  findScrollTop: (article: HTMLElement, fraction: number) => number;
}

export const ELEMENT_SCALE: ArticleScale = {
  measure(element) {
    const { top, height } = element.getBoundingClientRect();
    if (height === 0) return 0;
    return Math.min(1, Math.max(0, (window.innerHeight - top) / height));
  },
  findScrollTop(element, fraction) {
    const { top, height } = element.getBoundingClientRect();
    return window.scrollY + top + height * fraction - window.innerHeight;
  },
};

type ScrollStore = Pick<DisplayStore, "returnFraction" | "recordRead" | "stopReturning">;

/**
 * Keeps an article where the store wants it until the reader scrolls, then reports where they are. The article has to
 * scroll with the window.
 */
export class ArticleScrollTracker {
  private hadInput = false;
  private keptScroll = 0;
  /** The scroll position last aimed for, which only changes with the layout. */
  private target: number | null = null;
  private settleTimer: number | undefined;
  private stopFollowing: (() => void) | null = null;
  private readonly resizeObserver = new ResizeObserver(() => this.handleResize());

  constructor(
    private readonly article: HTMLElement,
    private readonly store: ScrollStore,
    private readonly scale: ArticleScale,
  ) {}

  start(): void {
    this.stopFollowing = reaction(
      () => this.store.returnFraction,
      () => this.aimAgain(),
      { fireImmediately: true },
    );
    this.resizeObserver.observe(this.article);
    window.addEventListener("scroll", this.handleScroll, { passive: true });
    for (const name of INPUT_EVENTS) window.addEventListener(name, this.noteInput, { passive: true, capture: true });
  }

  stop(): void {
    this.stopFollowing?.();
    this.resizeObserver.disconnect();
    window.removeEventListener("scroll", this.handleScroll);
    for (const name of INPUT_EVENTS) window.removeEventListener(name, this.noteInput, { capture: true });
    clearTimeout(this.settleTimer);
    this.markLoading(false);
  }

  private readonly noteInput = (): void => {
    this.hadInput = true;
  };

  private readonly handleScroll = (): void => {
    this.keepPlace();
    this.reportPlace();
  };

  private handleResize(): void {
    this.keepPlace();
    // Until images load, an article is shorter than it will be, so it isn't measured straight away.
    clearTimeout(this.settleTimer);
    this.markLoading(true);
    this.settleTimer = window.setTimeout(() => {
      this.reportPlace();
      this.markLoading(false);
    }, SETTLE_MS);
  }

  /** Nothing shows that the article is yet to be measured, but the end-to-end tests have to wait for it. */
  private markLoading(isLoading: boolean): void {
    this.article.toggleAttribute("data-loading", isLoading);
  }

  private aimAgain(): void {
    // The click that asked to go elsewhere isn't scrolling.
    this.hadInput = false;
    this.target = null;
    this.keepPlace();
  }

  private keepPlace(): void {
    const { returnFraction } = this.store;
    if (returnFraction === null) return;
    const target = this.scale.findScrollTop(this.article, returnFraction);
    if (this.hasReaderScrolled(target)) {
      this.store.stopReturning();
      return;
    }
    this.target = target;
    // Browsers round to the screen's pixels, so correcting less than one could go back and forth forever.
    const isInPlace = Math.abs(target - window.scrollY) < 1;
    if (!isInPlace) window.scrollTo(0, target);
    this.keptScroll = window.scrollY;
  }

  private hasReaderScrolled(target: number): boolean {
    if (this.target === null || window.scrollY === this.keptScroll) return false;
    // Screen readers scroll without any input. After a layout change, though, the browser may have moved the page.
    const isLayoutSame = Math.abs(target - this.target) < 1;
    return this.hadInput || isLayoutSame;
  }

  private reportPlace(): void {
    this.store.recordRead(this.scale.measure(this.article), window.scrollY === 0);
  }
}
