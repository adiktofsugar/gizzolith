import { AddFeedStore, describeError, type FoundFeed } from "@feed-reader/core";
import { Button, Group, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import classes from "./FeedSearchResults.module.css";
import { useService } from "./hooks.ts";

function describeSource({ siteUrl, url, subscriberCount }: FoundFeed): string {
  const { hostname } = new URL(siteUrl ?? url);
  const site = hostname.replace(/^www\./, "");
  if (subscriberCount === null) return site;
  const subscribers = subscriberCount === 1 ? "1 subscriber" : `${subscriberCount.toLocaleString()} subscribers`;
  return `${site} · ${subscribers}`;
}

const FoundFeedRow = observer(function FoundFeedRow({ feed }: { feed: FoundFeed }) {
  const store = useService(AddFeedStore);
  const isAdded = store.isAdded(feed);
  const isChosen = store.chosenFeed === feed;
  const error = isChosen ? store.error : null;

  return (
    <li>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <div className={classes.details}>
          <Text>{feed.title}</Text>
          <Text size="sm" c="dimmed">
            {describeSource(feed)}
          </Text>
          {feed.description && (
            <Text size="sm" lineClamp={2}>
              {feed.description}
            </Text>
          )}
          {error !== null && (
            <Text size="sm" c="red" role="alert">
              {describeError(error)}
            </Text>
          )}
        </div>
        <Button
          className={classes.add}
          size="compact-sm"
          variant="default"
          aria-label={isAdded ? `Added ${feed.title}` : `Add ${feed.title}`}
          loading={isChosen && store.isWorking}
          disabled={isAdded || store.isWorking}
          onClick={() => void store.addFound(feed)}
        >
          {isAdded ? "Added" : "Add"}
        </Button>
      </Group>
    </li>
  );
});

export const FeedSearchResults = observer(function FeedSearchResults() {
  const store = useService(AddFeedStore);
  const { searchResults, shownFeeds } = store;
  if (!searchResults) return null;
  const { query, feeds } = searchResults;
  if (feeds.length === 0) return <Text c="dimmed">No feeds found for “{query}”</Text>;

  return (
    <>
      <Stack component="ul" className={classes.list} aria-label="Search results">
        {shownFeeds.map((feed) => (
          <FoundFeedRow key={feed.url} feed={feed} />
        ))}
      </Stack>
      {store.hasMoreFeeds && (
        <Button variant="default" onClick={() => store.showMoreFeeds()}>
          Show more of {feeds.length.toLocaleString()}
        </Button>
      )}
    </>
  );
});
