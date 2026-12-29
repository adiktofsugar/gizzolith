import { ContentQueue, type ExtraSession, FeedStore, InboxStore, LabelingStore, type Post } from "@feed-reader/core";
import { Anchor, Button, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { PrioritizedPosts } from "./PrioritiesPage.tsx";
import { useReportedAction, useService } from "./hooks.ts";

const SESSION_NAMES: Record<ExtraSession["source"], (count: number) => string> = {
  week: (count) => `${count} more from this week`,
  month: (count) => `${count} from the past month`,
  random: (count) => `${count} random`,
};

function countOf(count: number): string {
  return count === 1 ? "1 post" : `${count} posts`;
}

const Unlabelable = observer(function Unlabelable() {
  const { pendingCount, failedCount } = useService(InboxStore);
  return (
    <>
      {pendingCount > 0 && (
        <Group gap="xs" role="status">
          <Loader size="xs" />
          <Text c="dimmed">Preparing {countOf(pendingCount)}</Text>
        </Group>
      )}
      {failedCount > 0 && (
        <Text c="dimmed">
          Couldn't get {countOf(failedCount)} from this week.{" "}
          <Anchor component={Link} to="/posts">
            See all posts
          </Anchor>
        </Text>
      )}
    </>
  );
});

export const InboxPage = observer(function InboxPage() {
  const feeds = useService(FeedStore);
  const inbox = useService(InboxStore);
  const queue = useService(ContentQueue);
  const labeling = useService(LabelingStore);
  const navigate = useNavigate();
  const { run: load } = useReportedAction(() => inbox.load());

  const revision = feeds.revision;
  const finishedCount = queue.finishedCount;
  useEffect(() => {
    load();
    // `load` is a new function each render.
  }, [revision, finishedCount]);

  function startLabeling(posts: Post[]): void {
    labeling.start(posts, { address: "/" });
    void navigate("/label");
  }

  if (feeds.feeds.length === 0) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        Add a feed to get started.
      </Text>
    );
  }
  if (!inbox.isLoaded) return null;

  const { posts, extraSessions, pendingCount } = inbox;
  if (posts.length > 0) {
    return (
      <Stack align="center" py="xl">
        <Title order={2}>{countOf(posts.length)} to label</Title>
        <Button autoFocus size="lg" onClick={() => startLabeling(posts)}>
          Start
        </Button>
        <Unlabelable />
      </Stack>
    );
  }
  return (
    <Stack>
      {pendingCount === 0 && <Title order={2}>Your inbox is clear</Title>}
      <Unlabelable />
      {extraSessions.length > 0 && (
        <Group gap="xs">
          <Text c="dimmed">Label some more:</Text>
          {extraSessions.map(({ source, posts: extraPosts }) => (
            <Button key={source} variant="default" size="compact-md" onClick={() => startLabeling(extraPosts)}>
              {SESSION_NAMES[source](extraPosts.length)}
            </Button>
          ))}
        </Group>
      )}
      <PrioritizedPosts />
    </Stack>
  );
});
