import { ContentQueue, FeedStore, StorageStore } from "@feed-reader/core";
import { Stack, Text, Title } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useEffect } from "react";
import { ErrorAlert } from "../ui/ErrorAlert.tsx";
import { useService } from "../ui/hooks.ts";
import { LoadStatus } from "../ui/LoadStatus.tsx";
import { useClearedErrors } from "../ui/use-cleared-errors.ts";
import { ConfirmedButton } from "./ConfirmedButton.tsx";
import { LastPrioritized } from "./LastPrioritized.tsx";
import { PriorityCleanup } from "./PriorityCleanup.tsx";
import { SpaceUsage } from "./SpaceUsage.tsx";
import { StorageGroup } from "./StorageGroup.tsx";

const SavedContent = observer(function SavedContent() {
  const store = useService(StorageStore);
  const { revision } = useService(FeedStore);
  const queue = useService(ContentQueue);
  const { finishedCount } = queue;
  const { freeSpace } = queue.asyncStates;
  const { load, emptyCache, deleteFeedContent } = store.asyncStates;
  useClearedErrors([emptyCache, deleteFeedContent]);

  useEffect(() => {
    void store.load();
  }, [store, revision, finishedCount]);

  const loadStatus = (
    <LoadStatus
      errorTitle="Couldn't measure saved content"
      error={load.error}
      isLoaded={store.usage !== null}
      onRetry={() => void store.load()}
    />
  );
  if (!store.usage) return loadStatus;

  async function retryFreeingSpace(): Promise<void> {
    await queue.freeSpace();
    await store.load();
  }

  const { feed, small, large } = store.usage;
  return (
    <>
      {loadStatus}
      <StorageGroup
        name="Cache"
        description="Images in posts, and copies of the pages and PDFs that posts link to, for reading offline. They can be downloaded again."
      >
        <SpaceUsage
          name="Articles"
          description="Pages, images and smaller PDFs. When this is full, posts you're done with are removed first, then those unused for longest."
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
          action={() => void store.emptyCache()}
          isRunning={emptyCache.isLoading}
        >
          <Text>
            Posts download their page or PDF, and their images, again when you open them. That needs a connection, and only works while the
            site still has it.
          </Text>
        </ConfirmedButton>
        <ErrorAlert
          title="Couldn't remove old files from the cache"
          error={freeSpace.error}
          onRetry={() => void retryFreeingSpace()}
        />
        <ErrorAlert title="Couldn't empty the cache" error={emptyCache.error} />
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
          action={() => void store.deleteFeedContent()}
          isRunning={deleteFeedContent.isLoading}
        >
          <Text>
            The next check for new posts only brings back what feeds still have, which is usually just their latest
            posts. Older posts may be left with nothing to read.
          </Text>
          <Text>Your feeds, the list of posts, priorities, lists and history are kept.</Text>
        </ConfirmedButton>
        <ErrorAlert title="Couldn't delete feed content" error={deleteFeedContent.error} />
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
