import { Button, Group, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { ErrorAlert } from "../ui/ErrorAlert.tsx";
import { LoadStatus } from "../ui/LoadStatus.tsx";
import { useClearedErrors } from "../ui/use-cleared-errors.ts";
import { useInbox } from "../ui/use-inbox.ts";

const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function describeTime(time: number | null): string {
  if (time === null) return "Never";
  const isToday = new Date(time).toDateString() === new Date().toDateString();
  return isToday ? `Today at ${timeFormat.format(time)}` : dateTimeFormat.format(time);
}

export const LastPrioritized = observer(function LastPrioritized() {
  const inbox = useInbox();
  const { load, clearLastPrioritized } = inbox.asyncStates;
  useClearedErrors([clearLastPrioritized]);
  const loadStatus = (
    <LoadStatus
      errorTitle="Couldn't load when you last prioritized"
      error={load.error}
      isLoaded={inbox.isLoaded}
      onRetry={() => void inbox.load()}
    />
  );
  if (!inbox.isLoaded) return loadStatus;

  const { lastPrioritizedAt } = inbox;
  return (
    <Stack component="section" aria-label="Last prioritized" gap="xs">
      {loadStatus}
      <Group justify="space-between">
        <Title order={4}>Last prioritized</Title>
        <Text>{describeTime(lastPrioritizedAt)}</Text>
      </Group>
      <Text size="sm" c="dimmed">
        When you last finished a batch of posts. Home asks you to prioritize more prominently until you've done that each
        day. Clearing this makes it ask again today, and keeps your priorities.
      </Text>
      <Group>
        <Button
          variant="default"
          aria-label="Clear last prioritized"
          disabled={lastPrioritizedAt === null}
          loading={clearLastPrioritized.isLoading}
          onClick={() => void inbox.clearLastPrioritized()}
        >
          Clear
        </Button>
      </Group>
      <ErrorAlert title="Couldn't clear this" error={clearLastPrioritized.error} />
    </Stack>
  );
});
