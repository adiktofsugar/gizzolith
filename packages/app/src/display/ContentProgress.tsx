import { type ContentState, DisplayStore } from "@feed-reader/core";
import { Alert, Button, Group, Loader, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useService } from "../ui/hooks.ts";

const PROGRESS_DETAILS: Record<Exclude<ContentState["status"], "failed">, string> = {
  pending: "Waiting to get this post's content",
  downloading: "Downloading this post from its site",
  preparing: "Preparing this post's text",
  ready: "Opening",
};

/** Stands in for a post that can't be read yet. */
export const ContentProgress = observer(function ContentProgress() {
  const store = useService(DisplayStore);
  const { state } = store;
  if (!state) return <div data-loading hidden />;
  if (state.status === "failed") {
    return (
      <Alert color="yellow" title="Couldn't get this post's content">
        <Stack gap="xs" align="flex-start">
          {state.problem}
          <Button variant="default" size="xs" onClick={() => void store.retry()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  }
  return (
    <Group gap="xs" role="status" data-loading>
      <Loader size="xs" />
      <Text c="dimmed">{PROGRESS_DETAILS[state.status]}</Text>
    </Group>
  );
});
