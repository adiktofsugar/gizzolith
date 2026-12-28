import { type Feed, FeedStore } from "@feed-reader/core";
import { ActionIcon, Alert, Anchor, Button, Group, Stack, Text, TextInput, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPencil } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { type FormEvent, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { PostTable } from "./PostTable.tsx";
import { useService } from "./service-context.ts";
import { useReportedAction } from "./use-reported-action.ts";

function FeedName({ feed }: { feed: Feed }) {
  const store = useService(FeedStore);
  const [draft, setDraft] = useState<string | null>(null);
  const save = useReportedAction(async (title: string) => {
    await store.renameFeed(feed.id, title);
    setDraft(null);
  });

  if (draft === null) {
    return (
      <Group gap="xs">
        <Title order={2}>{feed.title}</Title>
        <ActionIcon variant="subtle" aria-label="Rename feed" onClick={() => setDraft(feed.title)}>
          <IconPencil size={18} />
        </ActionIcon>
      </Group>
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    save.run(draft ?? "");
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
        />
        <Button type="submit" loading={save.isRunning}>
          Save
        </Button>
        <Button variant="default" onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </Group>
    </form>
  );
}

export const FeedPage = observer(function FeedPage() {
  const store = useService(FeedStore);
  const navigate = useNavigate();
  const feedId = Number(useParams().feedId);
  const feed = store.allFeeds.find((candidate) => candidate.id === feedId);

  const restore = useReportedAction(() => store.restoreFeed(feedId));
  const remove = useReportedAction(async (title: string) => {
    await store.removeFeed(feedId);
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
              restore.run();
              notifications.hide(notificationId);
            }}
          >
            Undo
          </Button>
        </Group>
      ),
    });
  });

  if (!feed) return <Text>This feed doesn't exist.</Text>;
  if (feed.removedAt !== null) {
    return (
      <Group>
        <Text>You removed {feed.title}.</Text>
        <Button variant="default" onClick={() => restore.run()}>
          Restore
        </Button>
      </Group>
    );
  }

  const pageAddress = feed.siteUrl ?? feed.url;
  return (
    <Stack>
      <Group justify="space-between" align="flex-start">
        <div>
          <FeedName key={feed.id} feed={feed} />
          <Anchor href={pageAddress} target="_blank" rel="noreferrer" size="sm" c="dimmed">
            {pageAddress}
          </Anchor>
        </div>
        <Button variant="subtle" color="red" loading={remove.isRunning} onClick={() => remove.run(feed.title)}>
          Remove feed
        </Button>
      </Group>
      {feed.lastError && (
        <Alert color="red" title="The last refresh failed">
          {feed.lastError}
        </Alert>
      )}
      <PostTable filter={{ feedId }} showFeed={false} emptyMessage="This feed has no posts." />
    </Stack>
  );
});
