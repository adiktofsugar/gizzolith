import { DisplayStore, type PostDetails } from "@feed-reader/core";
import { Button, Container, Group, Text } from "@mantine/core";
import { useInViewport } from "@mantine/hooks";
import { IconArrowDown } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { reportError, useService } from "../ui/hooks.ts";
import classes from "./DisplayPage.module.css";
import { TagEditor } from "./TagEditor.tsx";

const SCROLL_PAUSE_MS = 500;

const ReadPercent = observer(function ReadPercent() {
  const store = useService(DisplayStore);
  const { readPercent, lastPercent } = store;

  useEffect(() => {
    const timer = window.setTimeout(() => void store.saveProgress().catch(reportError), SCROLL_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [store, readPercent, lastPercent]);
  useEffect(() => () => void store.saveProgress().catch(reportError), [store]);

  return (
    <Text size="sm" className={classes.percent}>
      {readPercent}% read
    </Text>
  );
});

/** Floats above the footer, so nothing moves when it goes away. */
const SkipButton = observer(function SkipButton() {
  const store = useService(DisplayStore);
  const { skippablePercent } = store;
  if (skippablePercent === null) return null;
  return (
    <div className={classes.skip}>
      <Button radius="xl" leftSection={<IconArrowDown size={16} />} onClick={() => store.skipToFurthest()}>
        Go to furthest read ({skippablePercent}%)
      </Button>
    </div>
  );
});

/** Stays in view while reading, which is when tags come to mind, then settles in at the end of the post. */
export function DisplayFooter({ post }: { post: PostDetails }) {
  const { ref: endRef, inViewport: isAtEnd } = useInViewport<HTMLDivElement>();
  return (
    <>
      <footer className={classes.footer} data-at-end={isAtEnd || undefined}>
        <SkipButton />
        <Container size="md">
          <Group wrap="nowrap" className={classes.footerContent}>
            <TagEditor post={post} />
            <ReadPercent />
          </Group>
        </Container>
      </footer>
      <div ref={endRef} className={classes.end} />
    </>
  );
}
