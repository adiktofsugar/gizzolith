import { ContentQueue, FeedStore, type Post, type PostFilter, PostListStoreFactory } from "@feed-reader/core";
import { Anchor, Button, Center, Group, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { PostContentState } from "../content/PostContentState.tsx";
import { DoneButton } from "./DoneButton.tsx";
import { ErrorAlert } from "./ErrorAlert.tsx";
import { LoadStatus } from "./LoadStatus.tsx";
import classes from "./PostTable.module.css";
import { PriorityArrows } from "./PriorityArrows.tsx";
import { ReadProgress } from "./ReadProgress.tsx";
import { useService } from "./hooks.ts";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const openedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

interface PostRowProps {
  post: Post;
  showFeed: boolean;
  showOpened: boolean;
}

function PostRow({ post, showFeed, showOpened }: PostRowProps) {
  const { pathname, search } = useLocation();
  return (
    <li className={classes.row}>
      <Group gap="xs" wrap="nowrap" align="flex-start">
        <Anchor
          component={Link}
          to={`/display/${post.feedId}/${post.id}`}
          state={{ listAddress: `${pathname}${search}` }}
          className={classes.title}
        >
          {post.title}
        </Anchor>
        <div className={classes.actions}>
          {post.readPercent !== null && <ReadProgress percent={post.readPercent} />}
          <Group gap="xs" wrap="nowrap">
            <DoneButton post={post} size="compact-xs" />
            <PriorityArrows post={post} />
          </Group>
        </div>
      </Group>
      <Group gap="xs" className={classes.details}>
        {showFeed && (
          <Anchor component={Link} to={`/feeds/${post.feedId}`} size="sm" c="dimmed">
            {post.feedTitle}
          </Anchor>
        )}
        {post.author && (
          <Text size="sm" c="dimmed">
            {post.author}
          </Text>
        )}
        <Text size="sm" c="dimmed" component="time" dateTime={new Date(post.date).toISOString()}>
          {dateFormat.format(post.date)}
        </Text>
        {showOpened && post.lastOpenedAt !== null && (
          <Text size="sm" c="dimmed">
            Opened {openedFormat.format(post.lastOpenedAt)}
          </Text>
        )}
        <div className={classes.length}>
          <PostContentState post={post} />
        </div>
      </Group>
    </li>
  );
}

interface PostTableProps {
  filter: PostFilter;
  showFeed?: boolean;
  emptyMessage: string;
}

export const PostTable = observer(function PostTable({ filter, showFeed = true, emptyMessage }: PostTableProps) {
  const feeds = useService(FeedStore);
  const queue = useService(ContentQueue);
  const stores = useService(PostListStoreFactory);
  const [store] = useState(() => stores.create());

  const filterContents = JSON.stringify(filter);
  const revision = feeds.revision;
  useEffect(() => {
    void store.show(filter);
    // `filter` is often new each render; only these values decide what to load.
  }, [filterContents, revision]);

  const { posts } = store;
  useEffect(() => queue.moveToFront(posts), [queue, posts]);

  const { show, showMore } = store.asyncStates;
  const loadStatus = (
    <LoadStatus
      errorTitle="Couldn't load posts"
      error={show.error}
      isLoaded={store.isLoaded}
      onRetry={() => void store.show(filter)}
    />
  );
  if (!store.isLoaded) return loadStatus;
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
      <ul className={classes.list}>
        {posts.map((post) => (
          <PostRow key={post.id} post={post} showFeed={showFeed} showOpened={filter.opened === true} />
        ))}
      </ul>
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
