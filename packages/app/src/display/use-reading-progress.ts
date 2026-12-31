import { type RefObject, useEffect } from "react";

const SETTLE_MS = 500;

/** How much of an element has come up past the bottom of the window, from 0 to 1. */
export function measureScrolledPast(element: HTMLElement): number {
  const { top, height } = element.getBoundingClientRect();
  if (height === 0) return 0;
  return Math.min(1, Math.max(0, (window.innerHeight - top) / height));
}

/** Reports how far scrolling has reached, from 0 to 1. `measure` and `report` have to stay the same between renders. */
export function useReadingProgress(
  elementRef: RefObject<HTMLElement | null>,
  measure: (element: HTMLElement) => number,
  report: (fraction: number) => void,
): void {
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    let timer: number | undefined;

    function reportPlace(): void {
      report(measure(element!));
    }
    // Until images load, an article is shorter than it will be, so it isn't measured straight away.
    const resizeObserver = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(reportPlace, SETTLE_MS);
    });
    resizeObserver.observe(element);
    window.addEventListener("scroll", reportPlace, { passive: true });
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("scroll", reportPlace);
      clearTimeout(timer);
    };
  }, [elementRef, measure, report]);
}
