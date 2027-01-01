import { type InboxAge, InboxStore, PrioritizingStore } from "@feed-reader/core";
import { Button, Group, Loader, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useNavigate } from "react-router";
import { ErrorAlert } from "./ErrorAlert.tsx";
import { useService } from "./hooks.ts";
import { describePostCount } from "./post-count-text.ts";
import { useClearedErrors } from "./use-cleared-errors.ts";

const PrioritizeButton = observer(function PrioritizeButton({ age, isBold }: { age: InboxAge; isBold: boolean }) {
  const inbox = useService(InboxStore);
  const prioritizing = useService(PrioritizingStore);
  const navigate = useNavigate();
  const picking = inbox.pickStateOf(age);
  useClearedErrors([picking]);

  async function start(): Promise<void> {
    const batch = await inbox.pickBatch(age);
    if (!batch.isOk) return;
    prioritizing.start(batch.result);
    await navigate("/prioritize");
  }

  return (
    <>
      <Button
        autoFocus={isBold}
        size={isBold ? "xl" : "sm"}
        variant={isBold ? "filled" : "default"}
        loading={picking.isLoading}
        onClick={() => void start()}
      >
        Prioritize {describePostCount(inbox.batchSizeOf(age), age)}
      </Button>
      <ErrorAlert title="Couldn't start" error={picking.error} />
    </>
  );
});

function Preparing({ count, age }: { count: number; age: InboxAge }) {
  if (count === 0) return null;
  return (
    <Group gap="xs" role="status">
      <Loader size="xs" />
      <Text c="dimmed">Preparing {describePostCount(count, age)}</Text>
    </Group>
  );
}

export const NewPostsBanner = observer(function NewPostsBanner() {
  const inbox = useService(InboxStore);
  const { waiting, pending, failed } = inbox.counts.new;
  const { isPromptBold } = inbox;
  const isCaughtUp = waiting === 0 && pending === 0;
  return (
    <Stack component="section" aria-label="New posts" align="center" gap="xs">
      {waiting > 0 && <PrioritizeButton age="new" isBold={isPromptBold} />}
      {waiting > 0 && !isPromptBold && <Text c="dimmed">{describePostCount(waiting)} waiting</Text>}
      {isCaughtUp && <Text>You're all caught up!</Text>}
      <Preparing count={pending} age="new" />
      {failed > 0 && <Text c="dimmed">Couldn't get {describePostCount(failed, "new")}.</Text>}
    </Stack>
  );
});

/** Doesn't mention posts that failed, since old ones may never work again. */
export const OlderPostsBanner = observer(function OlderPostsBanner() {
  const { waiting, pending } = useService(InboxStore).counts.older;
  if (waiting === 0 && pending === 0) return null;
  return (
    <Stack component="section" aria-label="Older posts" align="center" gap="xs">
      {waiting > 0 && <PrioritizeButton age="older" isBold={false} />}
      <Preparing count={pending} age="older" />
    </Stack>
  );
});
