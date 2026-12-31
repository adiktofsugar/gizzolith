import type { PostDetails } from "@feed-reader/core";
import { Container, Group, Text } from "@mantine/core";
import { useInViewport } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { reportError } from "../ui/hooks.ts";
import classes from "./DisplayPage.module.css";
import type { DisplayStore } from "./DisplayStore.ts";
import { TagEditor } from "./TagEditor.tsx";

const SCROLL_PAUSE_MS = 500;

const ReadPercent = observer(function ReadPercent({ store }: { store: DisplayStore }) {
  const { readPercent } = store;

  useEffect(() => {
    const timer = window.setTimeout(() => void store.saveReadPercent().catch(reportError), SCROLL_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [store, readPercent]);
  useEffect(() => () => void store.saveReadPercent().catch(reportError), [store]);

  return (
    <Text size="sm" className={classes.percent}>
      {readPercent}% read
    </Text>
  );
});

/** Stays in view while reading, which is when tags come to mind, then settles in at the end of the post. */
export function DisplayFooter({ post, store }: { post: PostDetails; store: DisplayStore }) {
  const { ref: endRef, inViewport: isAtEnd } = useInViewport<HTMLDivElement>();
  return (
    <>
      <footer className={classes.footer} data-at-end={isAtEnd || undefined}>
        <Container size="md">
          <Group wrap="nowrap" className={classes.footerContent}>
            <TagEditor post={post} />
            <ReadPercent store={store} />
          </Group>
        </Container>
      </footer>
      <div ref={endRef} className={classes.end} />
    </>
  );
}
