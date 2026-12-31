import { DisplayStore } from "@feed-reader/core";
import { type RefObject, useLayoutEffect } from "react";
import { useService } from "../ui/hooks.ts";
import { type ArticleScale, ArticleScrollTracker } from "./ArticleScrollTracker.ts";

/** `scale` has to stay the same between renders. */
export function useArticleScrollTracker(articleRef: RefObject<HTMLElement | null>, scale: ArticleScale): void {
  const store = useService(DisplayStore);
  // Before the first paint, so the start of the article doesn't flash by.
  useLayoutEffect(() => {
    if (!articleRef.current) return;
    const tracker = new ArticleScrollTracker(articleRef.current, store, scale);
    tracker.start();
    return () => tracker.stop();
  }, [articleRef, store, scale]);
}
