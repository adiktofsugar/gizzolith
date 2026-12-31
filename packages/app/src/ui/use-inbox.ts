import { ContentQueue, FeedStore, InboxStore } from "@feed-reader/core";
import { useInterval } from "@mantine/hooks";
import { useEffect } from "react";
import { useService } from "./hooks.ts";

const DAY_CHECK_MS = 60_000;

/** Keeps the inbox up to date while the calling component, which has to be an observer, is shown. */
export function useInbox(): InboxStore {
  const inbox = useService(InboxStore);
  const { revision } = useService(FeedStore);
  const { finishedCount } = useService(ContentQueue);

  useEffect(() => {
    void inbox.load();
  }, [inbox, revision, finishedCount]);
  // A single timer set for midnight would be late after the computer sleeps.
  useInterval(() => void inbox.loadIfNewDay(), DAY_CHECK_MS, { autoInvoke: true });
  return inbox;
}
