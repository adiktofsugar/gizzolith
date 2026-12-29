import type { ContentState } from "@feed-reader/core";
import { Alert, Button, Group, Loader, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useReportedAction } from "../ui/hooks.ts";
import type { DisplayStore } from "./DisplayStore.ts";

const PROGRESS_DETAILS: Record<Exclude<ContentState["status"], "failed">, string> = {
  pending: "Waiting to get this post's content",
  downloading: "Downloading this post from its site",
  preparing: "Preparing this post's text",
  ready: "Opening",
};

/** Stands in for a post that can't be read yet. */
export const ContentProgress = observer(function ContentProgress({ store }: { store: DisplayStore }) {
  const retry = useReportedAction(() => store.retry());
  const { state } = store;
  if (!state) return null;
  if (state.status === "failed") {
    return (
      <Alert color="yellow" title="Couldn't get this post's content">
        <Stack gap="xs" align="flex-start">
          {state.problem}
          <Button variant="default" size="xs" onClick={() => retry.run()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  }
  return (
    <Group gap="xs" role="status">
      <Loader size="xs" />
      <Text c="dimmed">{PROGRESS_DETAILS[state.status]}</Text>
    </Group>
  );
});
