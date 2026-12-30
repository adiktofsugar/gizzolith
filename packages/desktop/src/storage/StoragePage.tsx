import { ContentQueue, FeedStore, StorageStore } from "@feed-reader/core";
import { Stack, Text, Title } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { ConfirmedButton } from "./ConfirmedButton.tsx";
import { LastPrioritized } from "./LastPrioritized.tsx";
import { PriorityCleanup } from "./PriorityCleanup.tsx";
import { SpaceUsage } from "./SpaceUsage.tsx";
import { StorageGroup } from "./StorageGroup.tsx";

const SavedContent = observer(function SavedContent() {
  const store = useService(StorageStore);
  const { revision } = useService(FeedStore);
  const { finishedCount } = useService(ContentQueue);
  const { run: load } = useReportedAction(() => store.load());

  useEffect(() => {
    load();
    // `load` is a new function each render.
  }, [revision, finishedCount]);

  if (!store.usage) return null;
  const { feed, small, large } = store.usage;
  return (
    <>
      <StorageGroup
        name="Cache"
        description="Copies of the pages and PDFs that posts link to, for reading offline. They can be downloaded again."
      >
        <SpaceUsage
          name="Articles"
          description="Pages and smaller PDFs. When this is full, posts you're done with are removed first, then those unused for longest."
          space={small}
        />
        <SpaceUsage
          name="Large files"
          description="Kept apart so that a few of them can't push out your articles. Space is freed the same way."
          space={large}
        />
        <ConfirmedButton
          name="Empty cache"
          question="Empty the cache?"
          confirmName="Delete files"
          variant="default"
          disabled={small.fileCount + large.fileCount === 0}
          action={() => store.emptyCache()}
        >
          <Text>
            Posts download their page or PDF again when you open them. That needs a connection, and only works while the
            site still has it.
          </Text>
        </ConfirmedButton>
      </StorageGroup>
      <StorageGroup name="Feeds">
        <SpaceUsage
          name="Feed content"
          description="What feeds themselves contained. It's never removed automatically, since most feeds only have their latest posts."
          space={feed}
        />
        <ConfirmedButton
          name="Delete feed content"
          question="Permanently delete feed content?"
          confirmName="Delete permanently"
          color="red"
          leftSection={<IconAlertTriangle size={16} />}
          disabled={feed.fileCount === 0}
          action={() => store.deleteFeedContent()}
        >
          <Text>
            Refreshing only brings back what feeds still have, which is usually just their latest posts. Older posts may
            be left with nothing to read.
          </Text>
          <Text>Your feeds, the list of posts, priorities, tags and history are kept.</Text>
        </ConfirmedButton>
      </StorageGroup>
    </>
  );
});

export function StoragePage() {
  return (
    <Stack gap="lg">
      <Title order={2}>Storage</Title>
      <SavedContent />
      <StorageGroup name="Inbox">
        <LastPrioritized />
        <PriorityCleanup />
      </StorageGroup>
    </Stack>
  );
}
