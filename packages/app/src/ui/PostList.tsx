import {
  ContentQueue,
  FeedStore,
  type ListedPost,
  ListPageScrollStore,
  type PostFilter,
  PostListStoreFactory,
} from "@feed-reader/core";
import { Button, Center, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import { useLocation } from "react-router";
import { ErrorAlert } from "./ErrorAlert.tsx";
import { LoadStatus } from "./LoadStatus.tsx";
import { useService } from "./hooks.ts";

interface PostListProps {
  filter: PostFilter;
  emptyMessage: string;
  /** Only called when there are posts. */
  children: (posts: ListedPost[]) => ReactNode;
}

/** Loads posts a page at a time, and leaves how they look to its caller. */
export const PostList = observer(function PostList({ filter, emptyMessage, children }: PostListProps) {
  const feeds = useService(FeedStore);
  const queue = useService(ContentQueue);
  const stores = useService(PostListStoreFactory);
  const scrolls = useService(ListPageScrollStore);
  const [store] = useState(() => stores.create());
  const { pathname, search } = useLocation();
  const address = `${pathname}${search}`;
  const [savedScroll] = useState(() => scrolls.find(address));

  const filterContents = JSON.stringify(filter);
  const revision = feeds.revision;
  useEffect(() => {
    void store.show(filter, savedScroll?.postCount);
    // `filter` is often new each render; only these values decide what to load.
  }, [filterContents, revision]);

  const { posts, isLoaded } = store;
  // Layout effects run before the browser draws the list at the top, and clean up while it still has its height.
  useLayoutEffect(() => {
    if (isLoaded && savedScroll && savedScroll.scrollY > 0) window.scrollTo(0, savedScroll.scrollY);
  }, [isLoaded, savedScroll]);
  useLayoutEffect(
    () => () => {
      // Leaving before the list is back would lose the place that it was going to.
      if (store.isLoaded) scrolls.save(address, { scrollY: window.scrollY, postCount: store.posts.length });
    },
    [address, store, scrolls],
  );
  useEffect(() => queue.moveToFront(posts), [queue, posts]);

  const { show, showMore } = store.asyncStates;
  const loadStatus = (
    <LoadStatus
      errorTitle="Couldn't load posts"
      error={show.error}
      isLoaded={isLoaded}
      onRetry={() => void store.show(filter)}
    />
  );
  if (!isLoaded) return loadStatus;
  if (posts.length === 0) {
    return (
      <>
        {loadStatus}
        <Text c="dimmed" ta="center" py="xl">
          {emptyMessage}
        </Text>
      </>
    );
  }
  return (
    <Stack>
      {loadStatus}
      {children(posts)}
      <ErrorAlert title="Couldn't load more posts" error={showMore.error} />
      {store.hasMore && (
        <Center>
          <Button variant="default" loading={showMore.isLoading} onClick={() => void store.showMore()}>
            Show more
          </Button>
        </Center>
      )}
    </Stack>
  );
});
