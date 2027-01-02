import { FeedStore } from "@feed-reader/core";
import { Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { AddFeedButton } from "./AddFeedButton.tsx";
import { FrontPage } from "./FrontPage.tsx";
import { LoadStatus } from "./LoadStatus.tsx";
import { Masthead } from "./Masthead.tsx";
import { NewPostsBanner, OlderPostsBanner } from "./PrioritizeBanner.tsx";
import { useService } from "./hooks.ts";
import { useInbox } from "./use-inbox.ts";

export const HomePage = observer(function HomePage() {
  const feeds = useService(FeedStore);
  const inbox = useInbox();

  if (feeds.feeds.length === 0) {
    return (
      <Stack align="center" py="xl">
        <Text c="dimmed">Add a feed to get started.</Text>
        <AddFeedButton />
      </Stack>
    );
  }

  const loadStatus = (
    <LoadStatus
      errorTitle="Couldn't load your inbox"
      error={inbox.asyncStates.load.error}
      isLoaded={inbox.isLoaded}
      onRetry={() => void inbox.load()}
    />
  );
  if (!inbox.isLoaded) return loadStatus;
  return (
    <div>
      <Masthead />
      <Stack gap="lg" mt="lg">
        {loadStatus}
        <NewPostsBanner />
        <FrontPage />
        <OlderPostsBanner />
      </Stack>
    </div>
  );
});
