import { AddFeedStore, ContentQueue, type Priority, PrioritizingStore, type Post } from "@feed-reader/core";
import { Anchor, Container, Group, Kbd, Progress, Text, Title } from "@mantine/core";
import { type HotkeyItem, useHotkeys } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { Link, Navigate } from "react-router";
import { describeWordCount } from "../content/word-count-text.ts";
import { isSearchOpen } from "../search/search-dialog.ts";
import { ErrorAlert } from "../ui/ErrorAlert.tsx";
import { useService } from "../ui/hooks.ts";
import { PriorityChoices } from "./PriorityChoices.tsx";
import classes from "./prioritizing.module.css";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

const PRIORITY_KEYS: [key: string, priority: Priority][] = [
  ["ArrowUp", "high"],
  ["ArrowLeft", "low"],
  ["ArrowRight", "mediocre"],
  ["W", "high"],
  ["A", "low"],
  ["D", "mediocre"],
];

function usePrioritizingKeys(store: PrioritizingStore): void {
  const addFeed = useService(AddFeedStore);

  /** Holding a key down would otherwise race through several posts. */
  function onFirstPress(perform: () => void) {
    return (event: KeyboardEvent) => {
      // A shared link or the search shortcut can open a dialog over this page.
      const isCovered = addFeed.isOpen || isSearchOpen();
      if (!event.repeat && !isCovered) perform();
    };
  }

  useHotkeys(PRIORITY_KEYS.map(([key, priority]): HotkeyItem => [key, onFirstPress(() => void store.choose(priority))]));
}

const PostCard = observer(function PostCard({ post }: { post: Post }) {
  const queue = useService(ContentQueue);
  const { wordCount } = queue.stateOf(post);
  return (
    <div className={classes.post}>
      <Title order={1} className={classes.title}>
        <Anchor
          component={Link}
          to={`/display/${post.feedId}/${post.id}`}
          state={{ listAddress: "/prioritize" }}
          inherit
          c="inherit"
        >
          {post.title}
        </Anchor>
      </Title>
      <Group justify="center" gap="xs">
        <Text c="dimmed">{post.feedTitle}</Text>
        {post.author && <Text c="dimmed">{post.author}</Text>}
        <Text c="dimmed" component="time" dateTime={new Date(post.date).toISOString()}>
          {dateFormat.format(post.date)}
        </Text>
      </Group>
      {wordCount !== null && <Text fw={600}>{describeWordCount(wordCount)}</Text>}
    </div>
  );
});

export const PrioritizingPage = observer(function PrioritizingPage() {
  const store = useService(PrioritizingStore);
  usePrioritizingKeys(store);

  const { post, posts, position } = store;
  if (!post) return <Navigate to="/" replace />;
  return (
    <Container component="main" size="md" className={classes.page}>
      <Group wrap="nowrap">
        <Progress value={(position / posts.length) * 100} flex={1} aria-label="Posts prioritized" />
        <Text size="sm" c="dimmed">
          {position + 1} of {posts.length}
        </Text>
        <Anchor component={Link} to="/" size="sm">
          Stop
        </Anchor>
      </Group>
      <PostCard post={post} />
      <ErrorAlert title="Couldn't save the priority" error={store.asyncStates.choose.error} />
      <PriorityChoices />
      <Text size="sm" c="dimmed" ta="center" className={classes.keyHint}>
        Arrows or <Kbd>WASD</Kbd> to choose
      </Text>
    </Container>
  );
});
