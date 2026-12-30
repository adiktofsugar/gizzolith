import { ContentQueue, FeedStore, type Post, type PostFilter, PostListStoreFactory } from "@feed-reader/core";
import { Anchor, Button, Center, Checkbox, Group, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { type MouseEvent, useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { PostContentState } from "../content/PostContentState.tsx";
import { DoneButton } from "./DoneButton.tsx";
import type { PostSelection } from "./PostSelection.ts";
import classes from "./PostTable.module.css";
import { PriorityArrows } from "./PriorityArrows.tsx";
import { ReadProgress } from "./ReadProgress.tsx";
import { useReportedAction, useService } from "./hooks.ts";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const openedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

interface PostRowProps {
  post: Post;
  showFeed: boolean;
  showOpened: boolean;
  selection?: PostSelection;
}

const PostRow = observer(function PostRow({ post, showFeed, showOpened, selection }: PostRowProps) {
  const { pathname, search } = useLocation();
  const isSelected = selection?.isSelected(post.id) ?? false;

  useEffect(() => {
    selection?.show(post.id);
    return () => selection?.hide(post.id);
  }, [selection, post.id]);

  function toggleFromRow(event: MouseEvent<HTMLLIElement>): void {
    const target = event.target as Element;
    // React also passes on clicks in popovers, which aren't inside the row on the page.
    const isInRow = event.currentTarget.contains(target);
    const isOnControl = target.closest("a, button, input") !== null;
    if (isInRow && !isOnControl) selection?.toggle(post.id);
  }

  return (
    <li
      className={classes.row}
      data-selectable={selection !== undefined || undefined}
      data-selected={isSelected || undefined}
      onClick={selection && toggleFromRow}
    >
      <Group gap="xs" wrap="nowrap" align="flex-start">
        {selection && (
          <Checkbox
            size="xs"
            mt={4}
            aria-label={`Select: ${post.title}`}
            checked={isSelected}
            onChange={() => selection.toggle(post.id)}
          />
        )}
        <div className={classes.title}>
          <Anchor
            component={Link}
            to={`/display/${post.feedId}/${post.id}`}
            state={{ listAddress: `${pathname}${search}` }}
          >
            {post.title}
          </Anchor>
        </div>
        {post.readPercent !== null && <ReadProgress percent={post.readPercent} />}
        <DoneButton post={post} size="compact-xs" />
        <PriorityArrows post={post} />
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
});

interface PostTableProps {
  filter: PostFilter;
  showFeed?: boolean;
  emptyMessage: string;
  /** Makes rows selectable. */
  selection?: PostSelection;
}

export const PostTable = observer(function PostTable(props: PostTableProps) {
  const { filter, showFeed = true, emptyMessage, selection } = props;
  const feeds = useService(FeedStore);
  const queue = useService(ContentQueue);
  const stores = useService(PostListStoreFactory);
  const [store] = useState(() => stores.create());
  const { run: show } = useReportedAction((next: PostFilter) => store.show(next));
  const showMore = useReportedAction(() => store.showMore());

  const filterContents = JSON.stringify(filter);
  const revision = feeds.revision;
  useEffect(() => {
    show(filter);
    // `show` and often `filter` are new each render; only these values decide what to load.
  }, [filterContents, revision]);

  const { posts } = store;
  useEffect(() => queue.moveToFront(posts), [queue, posts]);

  if (!store.isLoaded) return null;
  if (posts.length === 0) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        {emptyMessage}
      </Text>
    );
  }
  return (
    <Stack>
      <ul className={classes.list}>
        {posts.map((post) => (
          <PostRow
            key={post.id}
            post={post}
            showFeed={showFeed}
            showOpened={filter.opened === true}
            selection={selection}
          />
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
