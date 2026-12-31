import { FeedStore, TagStore } from "@feed-reader/core";
import { useEffect } from "react";
import { useService } from "./hooks.ts";

/** Keeps the shared list of tags current. Call it from an observer. */
export function useTags(): TagStore {
  const feeds = useService(FeedStore);
  const store = useService(TagStore);
  const revision = feeds.revision;
  useEffect(() => {
    void store.load();
  }, [store, revision]);
  return store;
}
