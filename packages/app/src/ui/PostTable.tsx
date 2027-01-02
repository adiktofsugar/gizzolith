import { type ListedPost, PostEditor, type PostFilter } from "@feed-reader/core";
import { Anchor, Group, Text } from "@mantine/core";
import { IconBookmarkOff } from "@tabler/icons-react";
import { Link, useLocation } from "react-router";
import { PostContentState } from "../content/PostContentState.tsx";
import { DoneButton } from "./DoneButton.tsx";
import { useReportedAction, useService } from "./hooks.ts";
import { PostList } from "./PostList.tsx";
import classes from "./PostTable.module.css";
import { PriorityArrows } from "./PriorityArrows.tsx";
import { ReadProgress } from "./ReadProgress.tsx";
import { RowAction } from "./RowAction.tsx";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const openedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

interface RemoveFromListProps {
  post: ListedPost;
  listId: number;
}

function RemoveFromList({ post, listId }: RemoveFromListProps) {
  const editor = useService(PostEditor);
  const remove = useReportedAction(() => editor.removeFromList(post.id, listId));
  return (
    <RowAction
      name="Remove from list"
      postTitle={post.title}
      variant="subtle"
      color="gray"
      size="sm"
      isDisabled={remove.isRunning}
      onClick={() => remove.run()}
    >
      <IconBookmarkOff size={16} />
    </RowAction>
  );
}

interface PostRowProps {
  post: ListedPost;
  /** The list being shown, if it's one that posts are saved to. */
  listId?: number;
  showFeed: boolean;
  showOpened: boolean;
}

function PostRow({ post, listId, showFeed, showOpened }: PostRowProps) {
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
            {listId !== undefined && <RemoveFromList post={post} listId={listId} />}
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
      {post.listNote !== null && (
        <Text size="sm" className={classes.note}>
          {post.listNote}
        </Text>
      )}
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
            <PostRow
              key={post.id}
              post={post}
              listId={filter.listId}
              showFeed={showFeed}
              showOpened={filter.opened === true}
            />
          ))}
        </ul>
      )}
    </PostList>
  );
}
