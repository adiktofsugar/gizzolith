import type { AsyncState } from "@feed-reader/core";
import { useEffect } from "react";

/** Shared stores outlive a page, so without this an old error would be there on the next visit. */
export function useClearedErrors(states: AsyncState[]): void {
  useEffect(
    () => () => {
      for (const state of states) state.clearError();
    },
    // The list is new each render, but what's in it isn't.
    states,
  );
}
