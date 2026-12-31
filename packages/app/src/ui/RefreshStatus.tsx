import { FeedStore } from "@feed-reader/core";
import { Button, Stack, Text } from "@mantine/core";
import { useForceUpdate, useInterval } from "@mantine/hooks";
import { IconRefresh } from "@tabler/icons-react";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { observer } from "mobx-react-lite";
import { useService } from "./hooks.ts";

dayjs.extend(relativeTime);

const TIME_UPDATE_MS = 60_000;

const LastChecked = observer(function LastChecked() {
  const { lastCheckedAt } = useService(FeedStore);
  const update = useForceUpdate();
  useInterval(update, TIME_UPDATE_MS, { autoInvoke: true });
  if (lastCheckedAt === null) return null;
  return (
    <Text size="xs" c="dimmed">
      Last checked {dayjs(lastCheckedAt).fromNow()}
    </Text>
  );
});

export const RefreshStatus = observer(function RefreshStatus() {
  const store = useService(FeedStore);
  const progress = store.refreshProgress;
  return (
    <Stack gap={4} align="center">
      <Button
        variant="default"
        leftSection={<IconRefresh size={16} />}
        disabled={store.isRefreshing || store.feeds.length === 0}
        onClick={() => void store.refreshAll({ retryFailed: true })}
      >
        {progress ? `Checking ${progress.done}/${progress.total}` : "Check for new posts"}
      </Button>
      <LastChecked />
    </Stack>
  );
});
