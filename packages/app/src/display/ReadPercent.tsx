import { DisplayStore } from "@feed-reader/core";
import { Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { reportError, useService } from "../ui/hooks.ts";
import classes from "./DisplayPage.module.css";

const SCROLL_PAUSE_MS = 500;

/** Shows a failure in a notification, since the page may be gone by then. */
async function saveProgress(store: DisplayStore): Promise<void> {
  const saving = await store.saveProgress();
  if (!saving.isOk) reportError(saving.error);
}

/** Stays in the corner while reading, and saves how far that got. */
export const ReadPercent = observer(function ReadPercent() {
  const store = useService(DisplayStore);
  const { readPercent, lastPercent } = store;

  useEffect(() => {
    const timer = window.setTimeout(() => void saveProgress(store), SCROLL_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [store, readPercent, lastPercent]);
  useEffect(() => () => void saveProgress(store), [store]);

  return (
    <Text size="sm" c="dimmed" className={classes.percent}>
      {readPercent}% read
    </Text>
  );
});
