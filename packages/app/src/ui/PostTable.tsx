import type { Post, PostFilter } from "@feed-reader/core";
import { Anchor, Group, Text } from "@mantine/core";
import { Link, useLocation } from "react-router";
import { PostContentState } from "../content/PostContentState.tsx";
import { DoneButton } from "./DoneButton.tsx";
import { PostList } from "./PostList.tsx";
import classes from "./PostTable.module.css";
import { PriorityArrows } from "./PriorityArrows.tsx";
import { ReadProgress } from "./ReadProgress.tsx";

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

export function PostTable({ filter, showFeed = true, emptyMessage }: PostTableProps) {
  return (
    <PostList filter={filter} emptyMessage={emptyMessage}>
      {(posts) => (
        <ul className={classes.list}>
          {posts.map((post) => (
            <PostRow key={post.id} post={post} showFeed={showFeed} showOpened={filter.opened === true} />
          ))}
        </ul>
      )}
    </PostList>
  );
}
