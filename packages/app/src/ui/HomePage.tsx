import { FeedStore, InboxStore, PrioritizingStore } from "@feed-reader/core";
import { Button, Group, Loader, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useNavigate } from "react-router";
import { AddFeedButton } from "./AddFeedButton.tsx";
import { DateRangePicker } from "./DateRangePicker.tsx";
import { ErrorAlert } from "./ErrorAlert.tsx";
import { LoadStatus } from "./LoadStatus.tsx";
import { ReadingList } from "./ReadingList.tsx";
import { useService } from "./hooks.ts";
import { describePostCount } from "./post-count-text.ts";
import { useClearedErrors } from "./use-cleared-errors.ts";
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
        <Text c="dimmed">Couldn't get {describePostCount(failedCount)} from these dates.</Text>
      )}
    </>
  );
});

const InboxPrompt = observer(function InboxPrompt() {
  const inbox = useService(InboxStore);
  const prioritizing = useService(PrioritizingStore);
  const navigate = useNavigate();
  const { pickBatch } = inbox.asyncStates;
  useClearedErrors([pickBatch]);

  async function start(): Promise<void> {
    const batch = await inbox.pickBatch();
    if (!batch.isOk) return;
    prioritizing.start(batch.result);
    await navigate("/prioritize");
  }

  const { waitingCount, pendingCount, batchSize, isPromptBig } = inbox;
  if (waitingCount === 0) {
    return (
      <>
        {pendingCount === 0 && <Text>You're all caught up!</Text>}
        <UnreadyPosts />
      </>
    );
  }
  const startError = <ErrorAlert title="Couldn't start" error={pickBatch.error} />;
  if (isPromptBig) {
    return (
      <Stack align="center" justify="center" gap="xl" mih="50vh">
        <Title order={3} fz="clamp(2.5rem, 9vw, 5rem)" ta="center">
          Prioritize {describePostCount(batchSize)}
        </Title>
        <Button autoFocus size="xl" loading={pickBatch.isLoading} onClick={() => void start()}>
          Start
        </Button>
        {startError}
        <UnreadyPosts />
      </Stack>
    );
  }
  return (
    <>
      <Group>
        <Text>{describePostCount(waitingCount)} to prioritize</Text>
        <Button size="xs" loading={pickBatch.isLoading} onClick={() => void start()}>
          Start
        </Button>
      </Group>
      {startError}
      <UnreadyPosts />
    </>
  );
});

export const HomePage = observer(function HomePage() {
  const feeds = useService(FeedStore);
  const inbox = useInbox();

  if (feeds.feeds.length === 0) {
    return (
      <Stack align="center" py="xl">
        <Text c="dimmed">Add a feed to get started.</Text>
        <AddFeedButton />
      </Stack>
    );
  }

  const { load, setRange } = inbox.asyncStates;
  const loadStatus = (
    <LoadStatus
      errorTitle="Couldn't load your inbox"
      error={load.error ?? setRange.error}
      isLoaded={inbox.isLoaded}
      onRetry={() => void inbox.load()}
    />
  );
  if (!inbox.isLoaded) return loadStatus;
  return (
    <Stack gap="xl">
      <Group>
        <AddFeedButton />
      </Group>
      <Stack component="section" aria-label="Inbox">
        <Group justify="space-between">
          <Title order={2}>Inbox</Title>
          <DateRangePicker name="Inbox dates" range={inbox.range} onChange={(range) => void inbox.setRange(range)} />
        </Group>
        {loadStatus}
        <InboxPrompt />
      </Stack>
      <ReadingList />
    </Stack>
  );
});
