import { observable, runInAction } from "mobx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ELEMENT_SCALE, ArticleScrollTracker } from "../ArticleScrollTracker.ts";

const WINDOW_HEIGHT = 100;

describe("ArticleScrollTracker", () => {
  const recordRead = vi.fn();
  const place = observable({ returnFraction: null as number | null });
  const store = {
    get returnFraction() {
      return place.returnFraction;
    },
    stopReturning: () => returnTo(null),
    recordRead,
  };
  let article: HTMLElement;
  let articleHeight: number;
  let resize: () => void;
  let tracker: ArticleScrollTracker;

  function returnTo(fraction: number | null): void {
    runInAction(() => (place.returnFraction = fraction));
  }

  function moveTo(scrollY: number): void {
    const furthest = Math.max(0, articleHeight - WINDOW_HEIGHT);
    window.scrollY = Math.min(furthest, Math.max(0, scrollY));
  }

  function scrollTo(scrollY: number): void {
    moveTo(scrollY);
    window.dispatchEvent(new Event("scroll"));
  }

  function resizeTo(height: number): void {
    articleHeight = height;
    resize();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    recordRead.mockReset();
    articleHeight = 1000;
    vi.stubGlobal("innerHeight", WINDOW_HEIGHT);
    vi.stubGlobal("scrollY", 0);
    vi.stubGlobal("scrollTo", (_x: number, y: number) => moveTo(y));
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    article = document.createElement("article");
    article.getBoundingClientRect = () => new DOMRect(0, -window.scrollY, 100, articleHeight);
    tracker = new ArticleScrollTracker(article, store, ELEMENT_SCALE);
  });

  afterEach(() => {
    tracker.stop();
    returnTo(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("puts the saved place at the bottom of the window, and again as the article grows", () => {
    returnTo(0.5);
    tracker.start();
    expect(window.scrollY).toBe(400);
    resizeTo(2000);
    expect(window.scrollY).toBe(900);
    expect(place.returnFraction).toBe(0.5);
  });

  it("puts the article back when a layout change moves it", () => {
    returnTo(0.5);
    tracker.start();
    articleHeight = 2000;
    scrollTo(700);
    expect(window.scrollY).toBe(900);
    expect(place.returnFraction).toBe(0.5);
  });

  it("settles when the browser rounds the scroll position", () => {
    const roundedScrollTo = vi.fn((_x: number, y: number) => moveTo(y + 0.6));
    vi.stubGlobal("scrollTo", roundedScrollTo);
    returnTo(0.5);
    tracker.start();
    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("scroll"));
    expect(roundedScrollTo).toHaveBeenCalledTimes(1);
    expect(place.returnFraction).toBe(0.5);
  });

  it("lets go when the page scrolls without a layout change, as with a screen reader", () => {
    returnTo(0.5);
    tracker.start();
    scrollTo(300);
    expect(place.returnFraction).toBeNull();
    expect(recordRead).toHaveBeenLastCalledWith(0.4, false);
    resizeTo(2000);
    expect(window.scrollY).toBe(300);
  });

  it.each(["wheel", "touchmove", "keydown", "pointerdown"])(
    "lets go when the page scrolls after %s, even if the layout changed too",
    (input) => {
      returnTo(0.5);
      tracker.start();
      window.dispatchEvent(new Event(input));
      articleHeight = 2000;
      scrollTo(300);
      expect(window.scrollY).toBe(300);
      expect(place.returnFraction).toBeNull();
    },
  );

  it("doesn't take input that scrolls nothing for scrolling", () => {
    returnTo(0.5);
    tracker.start();
    window.dispatchEvent(new Event("keydown"));
    resizeTo(2000);
    expect(window.scrollY).toBe(900);
    expect(place.returnFraction).toBe(0.5);
  });

  it("goes to another place when asked, without taking that click for scrolling", () => {
    returnTo(0.5);
    tracker.start();
    window.dispatchEvent(new Event("pointerdown"));
    returnTo(0.8);
    expect(window.scrollY).toBe(700);
    articleHeight = 2000;
    scrollTo(1000);
    expect(window.scrollY).toBe(1500);
    expect(place.returnFraction).toBe(0.8);
  });

  it("measures a new post once it stops growing", () => {
    tracker.start();
    resizeTo(500);
    vi.advanceTimersByTime(400);
    resizeTo(400);
    vi.advanceTimersByTime(400);
    expect(recordRead).not.toHaveBeenCalled();
    expect(article.hasAttribute("data-loading")).toBe(true);
    vi.advanceTimersByTime(100);
    expect(article.hasAttribute("data-loading")).toBe(false);
    expect(recordRead).toHaveBeenCalledExactlyOnceWith(0.25, true);
  });

  it("does nothing after it's stopped", () => {
    tracker.start();
    resizeTo(500);
    tracker.stop();
    expect(article.hasAttribute("data-loading")).toBe(false);
    scrollTo(300);
    returnTo(0.5);
    vi.runAllTimers();
    expect(recordRead).not.toHaveBeenCalled();
    expect(window.scrollY).toBe(300);
  });
});
