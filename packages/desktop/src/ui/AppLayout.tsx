import { FeedStore } from "@feed-reader/core";
import { Anchor, Button, Container, Group } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconPlus, IconRefresh } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { Link, Route, Routes } from "react-router";
import { AddFeedDialog } from "./AddFeedDialog.tsx";
import { AllPostsPage } from "./AllPostsPage.tsx";
import { FeedPage } from "./FeedPage.tsx";
import { FeedsPage } from "./FeedsPage.tsx";
import { useService } from "./service-context.ts";
import { useReportedAction } from "./use-reported-action.ts";

const RefreshButton = observer(function RefreshButton() {
  const store = useService(FeedStore);
  const refresh = useReportedAction(() => store.refreshAll());
  const progress = store.refreshProgress;
  return (
    <Button
      variant="default"
      leftSection={<IconRefresh size={16} />}
      disabled={store.isRefreshing || store.feeds.length === 0}
      onClick={refresh.run}
    >
      {progress ? `Refreshing ${progress.done}/${progress.total}` : "Refresh all"}
    </Button>
  );
});

export function AppLayout() {
  const [isAdding, addDialog] = useDisclosure(false);
  return (
    <Container size="md" py="md">
      <Group component="header" justify="space-between" mb="md">
        <Group component="nav">
          <Anchor component={Link} to="/" fw={600}>
            Posts
          </Anchor>
          <Anchor component={Link} to="/feeds" fw={600}>
            Feeds
          </Anchor>
          <Anchor component={Link} to="/reader-trial" fw={600}>
            Reader trial
          </Anchor>
        </Group>
        <Group gap="xs">
          <RefreshButton />
          <Button leftSection={<IconPlus size={16} />} onClick={addDialog.open}>
            Add feed
          </Button>
        </Group>
      </Group>
      <main>
        <Routes>
          <Route path="/" element={<AllPostsPage />} />
          <Route path="/feeds" element={<FeedsPage />} />
          <Route path="/feeds/:feedId" element={<FeedPage />} />
          <Route path="*" element="Page not found" />
        </Routes>
      </main>
      <AddFeedDialog opened={isAdding} onClose={addDialog.close} />
    </Container>
  );
}
