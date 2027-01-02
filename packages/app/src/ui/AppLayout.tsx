import { FeedStore } from "@feed-reader/core";
import { Anchor, Burger, Container, Drawer, Group, NavLink as DrawerLink } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { NavLink, Route, Routes } from "react-router";
import { ListPage } from "../lists/ListPage.tsx";
import { ListsPage } from "../lists/ListsPage.tsx";
import { SearchButton } from "../search/SearchButton.tsx";
import { StoragePage } from "../storage/StoragePage.tsx";
import classes from "./AppLayout.module.css";
import { ErrorAlert } from "./ErrorAlert.tsx";
import { FeedPage } from "./FeedPage.tsx";
import { FeedsPage } from "./FeedsPage.tsx";
import { HistoryPage } from "./HistoryPage.tsx";
import { HomePage } from "./HomePage.tsx";
import { RefreshStatus } from "./RefreshStatus.tsx";
import { useService } from "./hooks.ts";

const PAGES = [
  { address: "/", name: "Home" },
  { address: "/lists", name: "Lists" },
  { address: "/history", name: "History" },
  { address: "/feeds", name: "Feeds" },
  { address: "/storage", name: "Storage" },
];

/** Mantine's default. The links are centered on the button, and not on the time below it. */
const BUTTON_HEIGHT = 36;

const RefreshError = observer(function RefreshError() {
  const { refresh } = useService(FeedStore).asyncStates;
  return <ErrorAlert title="Couldn't check for new posts" error={refresh.error} onClose={() => refresh.clearError()} />;
});

function PageLinks() {
  return PAGES.map(({ address, name }) => (
    <Anchor key={address} component={NavLink} to={address} className={classes.navLink} fw={600}>
      {name}
    </Anchor>
  ));
}

function PageDrawer() {
  const [isOpen, drawer] = useDisclosure(false);
  return (
    <>
      <Burger opened={isOpen} size="sm" aria-label="Pages" aria-haspopup="dialog" onClick={drawer.open} />
      <Drawer
        opened={isOpen}
        onClose={drawer.close}
        position="left"
        size="min(18rem, 80vw)"
        title="Pages"
        closeButtonProps={{ "aria-label": "Close pages" }}
      >
        <nav>
          {PAGES.map(({ address, name }) => (
            <DrawerLink
              key={address}
              component={NavLink}
              to={address}
              label={name}
              classNames={{ label: classes.drawerLabel }}
              py="sm"
              onClick={drawer.close}
            />
          ))}
        </nav>
      </Drawer>
    </>
  );
}

export function AppLayout() {
  return (
    <Container size="md" py="md">
      <Group component="header" justify="space-between" align="flex-start" mb="md">
        <nav>
          <Group mih={BUTTON_HEIGHT} visibleFrom="sm">
            <PageLinks />
          </Group>
          <Group mih={BUTTON_HEIGHT} hiddenFrom="sm">
            <PageDrawer />
          </Group>
        </nav>
        <Group gap="xs" align="flex-start" wrap="nowrap">
          <SearchButton />
          <RefreshStatus />
        </Group>
      </Group>
      <RefreshError />
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/lists" element={<ListsPage />} />
          <Route path="/lists/:listId" element={<ListPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/feeds" element={<FeedsPage />} />
          <Route path="/feeds/:feedId" element={<FeedPage />} />
          <Route path="/storage" element={<StoragePage />} />
          <Route path="*" element="Page not found" />
        </Routes>
      </main>
    </Container>
  );
}
