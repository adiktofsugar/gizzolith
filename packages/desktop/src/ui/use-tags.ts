import { FeedStore, TagStore } from "@feed-reader/core";
import { useEffect } from "react";
import { useReportedAction, useService } from "./hooks.ts";

/** Keeps the shared list of tags current. Call it from an observer. */
export function useTags(): TagStore {
  const feeds = useService(FeedStore);
  const store = useService(TagStore);
  const { run: load } = useReportedAction(() => store.load());
  const revision = feeds.revision;
  useEffect(() => {
    load();
    // `load` is a new function each render.
  }, [revision]);
  return store;
}
