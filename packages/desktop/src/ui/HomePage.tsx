import { type DateRange, FeedStore, InboxStore, PrioritizingStore } from "@feed-reader/core";
import { Anchor, Button, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { Link, useNavigate } from "react-router";
import { DateRangePicker } from "./DateRangePicker.tsx";
import { ReadingList } from "./ReadingList.tsx";
import { useReportedAction, useService } from "./hooks.ts";
import { describePostCount } from "./post-count-text.ts";
import { useInbox } from "./use-inbox.ts";

const UnreadyPosts = observer(function UnreadyPosts() {
  const { pendingCount, failedCount } = useService(InboxStore);
  return (
    <>
      {pendingCount > 0 && (
        <Group gap="xs" role="status">
          <Loader size="xs" />
          <Text c="dimmed">Preparing {describePostCount(pendingCount)}</Text>
        </Group>
      )}
      {failedCount > 0 && (
        <Text c="dimmed">
          Couldn't get {describePostCount(failedCount)} from these dates.{" "}
          <Anchor component={Link} to="/posts">
            See all posts
          </Anchor>
        </Text>
      )}
    </>
  );
});

const InboxPrompt = observer(function InboxPrompt() {
  const inbox = useService(InboxStore);
  const prioritizing = useService(PrioritizingStore);
  const navigate = useNavigate();
  const start = useReportedAction(async () => {
    prioritizing.start(await inbox.pickBatch());
    await navigate("/prioritize");
  });

  const { waitingCount, pendingCount, batchSize, isPromptBig } = inbox;
  if (waitingCount === 0) {
    return (
      <>
        {pendingCount === 0 && <Text>You're all caught up!</Text>}
        <UnreadyPosts />
      </>
    );
  }
  if (isPromptBig) {
    return (
      <Stack align="center" justify="center" gap="xl" mih="50vh">
        <Title order={3} fz="clamp(2.5rem, 9vw, 5rem)" ta="center">
          Prioritize {describePostCount(batchSize)}
        </Title>
        <Button autoFocus size="xl" loading={start.isRunning} onClick={() => start.run()}>
          Start
        </Button>
        <UnreadyPosts />
      </Stack>
    );
  }
  return (
    <>
      <Group>
        <Text>{describePostCount(waitingCount)} to prioritize</Text>
        <Button size="xs" loading={start.isRunning} onClick={() => start.run()}>
          Start
        </Button>
      </Group>
      <UnreadyPosts />
    </>
  );
});

export const HomePage = observer(function HomePage() {
  const feeds = useService(FeedStore);
  const inbox = useInbox();
  const changeRange = useReportedAction((range: DateRange) => inbox.setRange(range));

  if (feeds.feeds.length === 0) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        Add a feed to get started.
      </Text>
    );
  }
  if (!inbox.isLoaded) return null;
  return (
    <Stack gap="xl">
      <Stack component="section" aria-label="Inbox">
        <Group justify="space-between">
          <Title order={2}>Inbox</Title>
          <DateRangePicker name="Inbox dates" range={inbox.range} onChange={changeRange.run} />
        </Group>
        <InboxPrompt />
      </Stack>
      <ReadingList />
    </Stack>
  );
});
