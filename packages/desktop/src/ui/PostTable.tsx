import { FeedStore, type Post, type PostFilter, PostListFactory, PostOpener } from "@feed-reader/core";
import { Anchor, Button, Center, Group, Stack, Text } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { type MouseEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import classes from "./PostTable.module.css";
import { useService } from "./service-context.ts";
import { useReportedAction } from "./use-reported-action.ts";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function PostRow({ post, showFeed }: { post: Post; showFeed: boolean }) {
  const opener = useService(PostOpener);
  const open = useReportedAction(() => opener.open(post));

  function handleClick(event: MouseEvent): void {
    event.preventDefault();
    open.run();
  }

  return (
    <li className={classes.row}>
      {post.url ? (
        <Anchor href={post.url} onClick={handleClick} className={classes.title}>
          {post.title}
        </Anchor>
      ) : (
        <Text className={classes.title}>{post.title}</Text>
      )}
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
  const store = useService(FeedStore);
  const lists = useService(PostListFactory);
  const [list] = useState(() => lists.create());
  const { run: show } = useReportedAction((next: PostFilter) => list.show(next));
  const showMore = useReportedAction(() => list.showMore());

  const { text, feedId } = filter;
  const revision = store.revision;
  useEffect(() => {
    show({ text, feedId });
    // `show` is a new function each render; only these values decide what to load.
  }, [text, feedId, revision]);

  if (!list.isLoaded) return null;
  if (list.posts.length === 0) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        {emptyMessage}
      </Text>
    );
  }
  return (
    <Stack>
      <ul className={classes.list}>
        {list.posts.map((post) => (
          <PostRow key={post.id} post={post} showFeed={showFeed} />
        ))}
      </ul>
      {list.hasMore && (
        <Center>
          <Button variant="default" loading={showMore.isRunning} onClick={showMore.run}>
            Show more
          </Button>
        </Center>
      )}
    </Stack>
  );
});
