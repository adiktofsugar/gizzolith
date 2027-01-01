import type { Page } from "@playwright/test";

/** Enough for a transition to start, or for the next step of a smoothed turn of the wheel. */
const STILL_FRAMES = 20;

/**
 * Waits until nothing on the page is loading, fading, sliding or scrolling. Anything else that a test has to wait for
 * should get a `data-loading` attribute in the app.
 */
export async function waitUntilStill(page: Page): Promise<void> {
  const progress = await page.evaluateHandle(() => ({ place: "", stillFrames: 0 }));
  await page.waitForFunction(
    ({ progress, stillFrames }) => {
      const isLoading = document.querySelector("[data-loading]") !== null;
      // Spinners are animations that never end, so only transitions count.
      const isChanging = document
        .getAnimations()
        .some((animation) => animation instanceof CSSTransition && animation.playState === "running");
      const parts = [...document.querySelectorAll("[data-index], article")];
      const edges = parts.map((part) => part.getBoundingClientRect()).map(({ top, height }) => [top, height]);
      const place = JSON.stringify([window.scrollY, document.body.scrollHeight, edges]);

      const isStill = !isLoading && !isChanging && place === progress.place;
      progress.stillFrames = isStill ? progress.stillFrames + 1 : 0;
      progress.place = place;
      return progress.stillFrames >= stillFrames;
    },
    { progress, stillFrames: STILL_FRAMES },
    { polling: "raf", timeout: 20_000 },
  );
  await progress.dispose();
}
