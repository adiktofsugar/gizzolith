import type { PostDetails } from "@feed-reader/core";
import { ActionIcon, Anchor, Button, Container, Group, Menu, Stack, Text, Title } from "@mantine/core";
import { IconArrowUpRight, IconDots, IconRotate } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { type CSSProperties, lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { NewTabOpener } from "../platform/NewTabOpener.ts";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { DoneButton } from "../ui/DoneButton.tsx";
import { ContentMenuItems } from "./ContentMenuItems.tsx";
import { ContentProgress } from "./ContentProgress.tsx";
import { DisplayFooter } from "./DisplayFooter.tsx";
import classes from "./DisplayPage.module.css";
import { type DisplayStore, DisplayStoreFactory } from "./DisplayStore.ts";
import { HEADER_HEIGHT } from "./header-height.ts";
import { NativeArticle } from "./NativeArticle.tsx";

// MuPDF is a 10 MB download that most posts don't need.
const PdfArticle = lazy(async () => {
  const module = await import("./PdfArticle.tsx");
  return { default: module.PdfArticle };
});

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

function PostHeading({ post, store }: { post: PostDetails; store: DisplayStore }) {
  const external = useService(NewTabOpener);
  const { url } = post;
  return (
    <div>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Title order={1}>{post.title}</Title>
        <Menu position="bottom-end">
          <Menu.Target>
            <ActionIcon variant="subtle" color="gray" aria-label={`Options for ${post.title}`}>
              <IconDots size={16} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <ContentMenuItems store={store} />
          </Menu.Dropdown>
        </Menu>
      </Group>
      <Group gap="xs">
        <Anchor component={Link} to={`/feeds/${post.feedId}`} size="sm" c="dimmed">
          {post.feedTitle}
        </Anchor>
        {post.author && (
          <Text size="sm" c="dimmed">
            {post.author}
          </Text>
        )}
        <Text size="sm" c="dimmed" component="time" dateTime={new Date(post.date).toISOString()}>
          {dateFormat.format(post.date)}
        </Text>
        {url && (
          <Anchor
            href={url}
            size="sm"
            onClick={(event) => {
              event.preventDefault();
              external.open(url);
            }}
          >
            View on site <IconArrowUpRight size={14} style={{ verticalAlign: "middle" }} />
          </Anchor>
        )}
      </Group>
    </div>
  );
}

const Article = observer(function Article({ store }: { store: DisplayStore }) {
  const { content } = store;
  const recordRead = useCallback(
    (fraction: number) => {
      const isAtStart = window.scrollY === 0;
      if (store.hasReset && isAtStart) return;
      store.recordRead(fraction);
    },
    [store],
  );
  if (!content) return <ContentProgress store={store} />;
  if (content.kind === "pdf") {
    return (
      <Suspense>
        <PdfArticle contents={content.contents} onRead={recordRead} />
      </Suspense>
    );
  }
  if (!content.html) return <Text c="dimmed">This post has no text to show here.</Text>;
  return <NativeArticle html={content.html} onRead={recordRead} />;
});

const ResetButton = observer(function ResetButton({ store }: { store: DisplayStore }) {
  const reset = useReportedAction(async () => {
    await store.resetReadPercent();
    window.scrollTo(0, 0);
  });
  return (
    <Button
      variant="default"
      size="md"
      leftSection={<IconRotate size={14} />}
      aria-label="Reset to 0% read"
      disabled={store.readPercent === 0}
      loading={reset.isRunning}
      onClick={() => reset.run()}
    >
      Reset
    </Button>
  );
});

interface DisplayProps {
  feedId: number;
  postId: number;
  listAddress: string;
}

const Display = observer(function Display({ feedId, postId, listAddress }: DisplayProps) {
  const stores = useService(DisplayStoreFactory);
  const [store] = useState(() => stores.create());
  const navigate = useNavigate();
  const { run: open } = useReportedAction(() => store.open(feedId, postId));
  useEffect(() => {
    open();
    return () => store.leave();
    // `open` is a new function each render.
  }, [store, feedId, postId]);

  const { post, isLoaded } = store;
  return (
    <div style={{ "--display-header-height": `${HEADER_HEIGHT}px` } as CSSProperties}>
      <header className={classes.header}>
        <Container size="md" className={classes.headerContent}>
          <Anchor component={Link} to={listAddress}>
            Back to posts
          </Anchor>
        </Container>
      </header>
      <Container size="md" pt="md">
        <Stack>
          {post && <PostHeading post={post} store={store} />}
          {!post && isLoaded && <Text>This post doesn't exist.</Text>}
          {post && !isLoaded && <Text c="dimmed">Loading...</Text>}
          {post && isLoaded && (
            <>
              <Article store={store} />
              <Group justify="center" pt="xl" pb="xs">
                <DoneButton post={post} size="md" onDone={() => navigate("/")} onNotDone={() => store.refreshPost()} />
                <ResetButton store={store} />
              </Group>
            </>
          )}
        </Stack>
      </Container>
      {post && <DisplayFooter post={post} store={store} />}
    </div>
  );
});

export function DisplayPage() {
  const params = useParams();
  const feedId = Number(params.feedId);
  const postId = Number(params.postId);
  const location = useLocation();
  // Following a footnote replaces the location state, so the address is read once.
  const [listAddress] = useState(() => (location.state as { listAddress?: string } | null)?.listAddress ?? "/");

  return <Display key={`${feedId}/${postId}`} feedId={feedId} postId={postId} listAddress={listAddress} />;
}
