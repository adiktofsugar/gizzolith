import { FeedStore } from "@feed-reader/core";
import { Anchor, Button, Container, Group } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconPlus, IconRefresh } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { Link, Route, Routes } from "react-router";
import { StoragePage } from "../storage/StoragePage.tsx";
import { AddFeedDialog } from "./AddFeedDialog.tsx";
import { AllPostsPage } from "./AllPostsPage.tsx";
import { ErrorAlert } from "./ErrorAlert.tsx";
import { FeedPage } from "./FeedPage.tsx";
import { FeedsPage } from "./FeedsPage.tsx";
import { HistoryPage } from "./HistoryPage.tsx";
import { HomePage } from "./HomePage.tsx";
import { TagPage, TagsPage } from "./TagsPage.tsx";
import { useService } from "./hooks.ts";

const PAGES = [
  { address: "/", name: "Home" },
  { address: "/tags", name: "Tags" },
  { address: "/posts", name: "Posts" },
  { address: "/history", name: "History" },
  { address: "/feeds", name: "Feeds" },
  { address: "/storage", name: "Storage" },
];

const RefreshButton = observer(function RefreshButton() {
  const store = useService(FeedStore);
  const progress = store.refreshProgress;
  return (
    <Button
      variant="default"
      leftSection={<IconRefresh size={16} />}
      disabled={store.isRefreshing || store.feeds.length === 0}
      onClick={() => void store.refreshAll()}
    >
      {progress ? `Refreshing ${progress.done}/${progress.total}` : "Refresh all"}
    </Button>
  );
});

const RefreshError = observer(function RefreshError() {
  const { refresh } = useService(FeedStore).asyncStates;
  return <ErrorAlert title="Couldn't refresh your feeds" error={refresh.error} onClose={() => refresh.clearError()} />;
});

export function AppLayout() {
  const [isAdding, addDialog] = useDisclosure(false);
  return (
    <Container size="md" py="md">
      <Group component="header" justify="space-between" mb="md">
        <Group component="nav">
          {PAGES.map(({ address, name }) => (
            <Anchor key={address} component={Link} to={address} fw={600}>
              {name}
            </Anchor>
          ))}
        </Group>
        <Group gap="xs">
          <RefreshButton />
          <Button leftSection={<IconPlus size={16} />} onClick={addDialog.open}>
            Add feed
          </Button>
        </Group>
      </Group>
      <RefreshError />
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/tags" element={<TagsPage />} />
          <Route path="/tags/:tag" element={<TagPage />} />
          <Route path="/posts" element={<AllPostsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/feeds" element={<FeedsPage />} />
          <Route path="/feeds/:feedId" element={<FeedPage />} />
          <Route path="/storage" element={<StoragePage />} />
          <Route path="*" element="Page not found" />
        </Routes>
      </main>
      <AddFeedDialog opened={isAdding} onClose={addDialog.close} />
    </Container>
  );
}
