import { type ExtraSession, FeedStore, InboxStore, LabelingStore, type Post } from "@feed-reader/core";
import { Button, Group, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { PrioritizedPosts } from "./PrioritiesPage.tsx";
import { useReportedAction, useService } from "./hooks.ts";

const SESSION_NAMES: Record<ExtraSession["source"], (count: number) => string> = {
  week: (count) => `${count} more from this week`,
  month: (count) => `${count} from the past month`,
  random: (count) => `${count} random`,
};

export const InboxPage = observer(function InboxPage() {
  const feeds = useService(FeedStore);
  const inbox = useService(InboxStore);
  const labeling = useService(LabelingStore);
  const navigate = useNavigate();
  const { run: load } = useReportedAction(() => inbox.load());

  const revision = feeds.revision;
  useEffect(() => {
    load();
    // `load` is a new function each render.
  }, [revision]);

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

  const { posts, extraSessions } = inbox;
  if (posts.length > 0) {
    return (
      <Stack align="center" py="xl">
        <Title order={2}>{posts.length === 1 ? "1 post to label" : `${posts.length} posts to label`}</Title>
        <Button autoFocus size="lg" onClick={() => startLabeling(posts)}>
          Start
        </Button>
      </Stack>
    );
  }
  return (
    <Stack>
      <Title order={2}>Your inbox is clear</Title>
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
