import { ContentQueue, type Excitement, LabelingStore, type Post } from "@feed-reader/core";
import { Anchor, Container, Group, Kbd, Progress, Text, Title } from "@mantine/core";
import { type HotkeyItem, useHotkeys } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { Link, Navigate } from "react-router";
import { describeWordCount } from "../content/word-count-text.ts";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { ExcitementChoices } from "./ExcitementChoices.tsx";
import classes from "./labeling.module.css";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

const EXCITEMENT_KEYS: [key: string, excitement: Excitement][] = [
  ["ArrowUp", "high"],
  ["ArrowLeft", "low"],
  ["ArrowRight", "mediocre"],
  ["W", "high"],
  ["A", "low"],
  ["D", "mediocre"],
];

function useLabelingKeys(store: LabelingStore): void {
  const choose = useReportedAction((excitement: Excitement) => store.choose(excitement));

  /** Holding a key down would otherwise race through several posts. */
  function onFirstPress(perform: () => void) {
    return (event: KeyboardEvent) => {
      if (!event.repeat) perform();
    };
  }

  useHotkeys([
    ...EXCITEMENT_KEYS.map(([key, excitement]): HotkeyItem => [key, onFirstPress(() => choose.run(excitement))]),
    ["Space", onFirstPress(() => store.skip())],
  ]);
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
          state={{ listAddress: "/label" }}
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

export const LabelingPage = observer(function LabelingPage() {
  const store = useService(LabelingStore);
  useLabelingKeys(store);

  const { post, posts, position, returnTo } = store;
  if (!post) return <Navigate to={returnTo.address} state={returnTo.state} replace />;
  return (
    <Container component="main" size="md" className={classes.page}>
      <Group wrap="nowrap">
        <Progress value={(position / posts.length) * 100} flex={1} aria-label="Posts labeled" />
        <Text size="sm" c="dimmed">
          {position + 1} of {posts.length}
        </Text>
        <Anchor component={Link} to={returnTo.address} state={returnTo.state} size="sm">
          Stop
        </Anchor>
      </Group>
      <PostCard post={post} />
      <ExcitementChoices />
      <Text size="sm" c="dimmed" ta="center">
        Arrows or <Kbd>WASD</Kbd> to choose, <Kbd>Space</Kbd> to skip
      </Text>
    </Container>
  );
});
