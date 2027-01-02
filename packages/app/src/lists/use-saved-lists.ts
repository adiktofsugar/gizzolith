import { FeedStore, SavedListStore } from "@feed-reader/core";
import { useEffect } from "react";
import { useService } from "../ui/hooks.ts";

/** Keeps the shared lists and their post counts current. Call it from an observer. */
export function useSavedLists(): SavedListStore {
  const feeds = useService(FeedStore);
  const store = useService(SavedListStore);
  const revision = feeds.revision;
  useEffect(() => {
    void store.load();
  }, [store, revision]);
  return store;
}
