import { FeedStore, type Post, type PostFilter, PostListStoreFactory } from "@feed-reader/core";
import { Anchor, Button, Center, Group, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import classes from "./PostTable.module.css";
import { useReportedAction, useService } from "./hooks.ts";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function PostRow({ post, showFeed }: { post: Post; showFeed: boolean }) {
  const { pathname, search } = useLocation();
  return (
    <li className={classes.row}>
      <Anchor
        component={Link}
        to={`/display/${post.feedId}/${post.id}`}
        state={{ listAddress: `${pathname}${search}` }}
        className={classes.title}
      >
        {post.title}
      </Anchor>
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
  const stores = useService(PostListStoreFactory);
  const [store] = useState(() => stores.create());
  const { run: show } = useReportedAction((next: PostFilter) => store.show(next));
  const showMore = useReportedAction(() => store.showMore());

  const { text, feedId } = filter;
  const revision = feeds.revision;
  useEffect(() => {
    show({ text, feedId });
    // `show` is a new function each render; only these values decide what to load.
  }, [text, feedId, revision]);

  if (!store.isLoaded) return null;
  if (store.posts.length === 0) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        {emptyMessage}
      </Text>
    );
  }
  return (
    <Stack>
      <ul className={classes.list}>
        {store.posts.map((post) => (
          <PostRow key={post.id} post={post} showFeed={showFeed} />
        ))}
      </ul>
      {store.hasMore && (
        <Center>
          <Button variant="default" loading={showMore.isRunning} onClick={showMore.run}>
            Show more
          </Button>
        </Center>
      )}
    </Stack>
  );
});
