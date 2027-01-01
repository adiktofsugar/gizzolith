import { describeError, type Feed, FeedStore } from "@feed-reader/core";
import { ActionIcon, Alert, Anchor, Button, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPencil } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { type FormEvent, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { LinkOpener } from "../platform/LinkOpener.ts";
import { ErrorAlert } from "./ErrorAlert.tsx";
import { PostTable } from "./PostTable.tsx";
import { useService } from "./hooks.ts";
import { useClearedErrors } from "./use-cleared-errors.ts";

const FeedName = observer(function FeedName({ feed }: { feed: Feed }) {
  const store = useService(FeedStore);
  const [draft, setDraft] = useState<string | null>(null);
  const { renameFeed } = store.asyncStates;

  function edit(): void {
    renameFeed.clearError();
    setDraft(feed.title);
  }

  if (draft === null) {
    return (
      <Group gap="xs">
        <Title order={2}>{feed.title}</Title>
        <ActionIcon variant="subtle" aria-label="Rename feed" onClick={edit}>
          <IconPencil size={18} />
        </ActionIcon>
      </Group>
    );
  }

  async function save(title: string): Promise<void> {
    const renaming = await store.renameFeed(feed.id, title);
    if (renaming.isOk) setDraft(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    void save(draft ?? "");
  }
  return (
    <form onSubmit={submit}>
      <Group gap="xs" align="flex-end">
        <TextInput
          autoFocus
          label="Feed name"
          description="Leave empty to use the feed's own name"
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          error={renameFeed.error !== null && describeError(renameFeed.error)}
        />
        <Button type="submit" loading={renameFeed.isLoading}>
          Save
        </Button>
        <Button variant="default" onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </Group>
    </form>
  );
});

const FeedDetails = observer(function FeedDetails({ feedId }: { feedId: number }) {
  const store = useService(FeedStore);
  const external = useService(LinkOpener);
  const navigate = useNavigate();
  const feed = store.allFeeds.find((candidate) => candidate.id === feedId);

  const { removeFeed, restoreFeed } = store.asyncStates;
  useClearedErrors([removeFeed, restoreFeed]);

  async function remove(title: string): Promise<void> {
    const removing = await store.removeFeed(feedId);
    if (!removing.isOk) return;
    await navigate("/feeds");
    const notificationId = notifications.show({
      autoClose: 10_000,
      message: (
        <Group justify="space-between">
          <Text size="sm">Removed {title}</Text>
          <Button
            size="compact-sm"
            variant="light"
            onClick={() => {
              void store.restoreFeed(feedId);
              notifications.hide(notificationId);
            }}
          >
            Undo
          </Button>
        </Group>
      ),
    });
  }

  if (!feed) return <Text>This feed doesn't exist.</Text>;
  if (feed.removedAt !== null) {
    return (
      <Stack>
        <Group>
          <Text>You removed {feed.title}.</Text>
          <Button variant="default" loading={restoreFeed.isLoading} onClick={() => void store.restoreFeed(feedId)}>
            Restore
          </Button>
        </Group>
        <ErrorAlert title="Couldn't restore the feed" error={restoreFeed.error} />
      </Stack>
    );
  }

  const pageAddress = feed.siteUrl ?? feed.url;
  return (
    <Stack>
      <Group justify="space-between" align="flex-start">
        <div>
          <FeedName key={feed.id} feed={feed} />
          <Anchor
            href={pageAddress}
            size="sm"
            c="dimmed"
            onClick={(event) => {
              event.preventDefault();
              external.open(pageAddress);
            }}
          >
            {pageAddress}
          </Anchor>
        </div>
        <Button variant="subtle" color="red" loading={removeFeed.isLoading} onClick={() => void remove(feed.title)}>
          Remove feed
        </Button>
      </Group>
      <ErrorAlert title="Couldn't remove the feed" error={removeFeed.error} />
      {feed.lastError && (
        <Alert color="red" title="Couldn't check this feed for new posts">
          {feed.lastError}
        </Alert>
      )}
      <PostTable filter={{ feedId }} showFeed={false} emptyMessage="This feed has no posts." />
    </Stack>
  );
});

export function FeedPage() {
  const feedId = Number(useParams().feedId);
  // Search can lead straight from one feed to another, which shouldn't inherit the first one's posts or errors.
  return <FeedDetails key={feedId} feedId={feedId} />;
}
