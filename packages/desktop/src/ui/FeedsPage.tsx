import { type Feed, FeedStore } from "@feed-reader/core";
import { Anchor, Button, Group, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import type { ReactNode } from "react";
import { Link } from "react-router";
import classes from "./PostTable.module.css";
import { useService } from "./service-context.ts";
import { useReportedAction } from "./use-reported-action.ts";

function downloadText(name: string, text: string): void {
  const objectUrl = URL.createObjectURL(new Blob([text], { type: "text/x-opml" }));
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = name;
  link.click();
  URL.revokeObjectURL(objectUrl);
}

function FeedRow({ feed, children }: { feed: Feed; children?: ReactNode }) {
  return (
    <li className={classes.row}>
      <Group justify="space-between">
        <div>
          <Anchor component={Link} to={`/feeds/${feed.id}`}>
            {feed.title}
          </Anchor>
          {feed.lastError && (
            <Text size="sm" c="red">
              {feed.lastError}
            </Text>
          )}
        </div>
        {children}
      </Group>
    </li>
  );
}

export const FeedsPage = observer(function FeedsPage() {
  const store = useService(FeedStore);
  const restore = useReportedAction((feedId: number) => store.restoreFeed(feedId));

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Feeds</Title>
        <Button
          variant="default"
          disabled={store.feeds.length === 0}
          onClick={() => downloadText("feeds.opml", store.exportOpml())}
        >
          Export OPML
        </Button>
      </Group>
      {store.feeds.length === 0 && <Text c="dimmed">Add a feed to get started.</Text>}
      <ul className={classes.list}>
        {store.feeds.map((feed) => (
          <FeedRow key={feed.id} feed={feed} />
        ))}
      </ul>
      {store.removedFeeds.length > 0 && (
        <section aria-label="Removed feeds">
          <Title order={3} size="h4">
            Removed
          </Title>
          <ul className={classes.list}>
            {store.removedFeeds.map((feed) => (
              <FeedRow key={feed.id} feed={feed}>
                <Button size="compact-sm" variant="default" onClick={() => restore.run(feed.id)}>
                  Restore
                </Button>
              </FeedRow>
            ))}
          </ul>
        </section>
      )}
    </Stack>
  );
});
