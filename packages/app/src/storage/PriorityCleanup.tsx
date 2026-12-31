import {
  type DateRange,
  FeedStore,
  findTimeSpan,
  LAST_WEEK,
  type Post,
  PostEditor,
  type PostFilter,
  PostListStoreFactory,
} from "@feed-reader/core";
import { Anchor, Button, Checkbox, Group, ScrollArea, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { type MouseEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { PRIORITY_NAMES } from "../prioritizing/priority-names.ts";
import { DateRangePicker } from "../ui/DateRangePicker.tsx";
import { ErrorAlert } from "../ui/ErrorAlert.tsx";
import { LoadStatus } from "../ui/LoadStatus.tsx";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { describePostCount } from "../ui/post-count-text.ts";
import classes from "./PriorityCleanup.module.css";

interface PriorityRowProps {
  post: Post;
  isSelected: boolean;
  onToggle: () => void;
}

function PriorityRow({ post, isSelected, onToggle }: PriorityRowProps) {
  function toggleFromRow(event: MouseEvent): void {
    const isOnControl = (event.target as Element).closest("a, input") !== null;
    if (!isOnControl) onToggle();
  }

  return (
    <li className={classes.row} data-selected={isSelected || undefined} onClick={toggleFromRow}>
      <Group wrap="nowrap">
        <Checkbox size="xs" aria-label={`Select: ${post.title}`} checked={isSelected} onChange={onToggle} />
        <div style={{ flex: 1 }}>
          <Anchor component={Link} to={`/display/${post.feedId}/${post.id}`} state={{ listAddress: "/storage" }}>
            {post.title}
          </Anchor>
          <Text size="sm" c="dimmed">
            {post.feedTitle}
          </Text>
        </div>
        {post.priority && <Text size="sm">{PRIORITY_NAMES[post.priority]}</Text>}
      </Group>
    </li>
  );
}

export const PriorityCleanup = observer(function PriorityCleanup() {
  const stores = useService(PostListStoreFactory);
  const editor = useService(PostEditor);
  const { revision } = useService(FeedStore);
  const [store] = useState(() => stores.create());
  const [range, setRange] = useState<DateRange>(LAST_WEEK);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const filter = useMemo((): PostFilter => {
    const { since = 0, before } = findTimeSpan(range, Date.now());
    return { prioritizedSince: since, prioritizedBefore: before };
  }, [range]);
  const clear = useReportedAction((postIds: number[]) => editor.clearPriorities(postIds));

  useEffect(() => {
    void store.show(filter);
  }, [store, filter, revision]);

  const { posts, isLoaded, hasMore } = store;
  const { show, showMore } = store.asyncStates;
  const postIds = posts.map((post) => post.id);
  // A post that's no longer listed mustn't be changed without being seen.
  const selectedIds = postIds.filter((postId) => selected.has(postId));
  const isAllSelected = selectedIds.length === posts.length;

  function toggle(postId: number): void {
    const next = new Set(selected);
    if (!next.delete(postId)) next.add(postId);
    setSelected(next);
  }

  function changeRange(next: DateRange): void {
    setSelected(new Set());
    setRange(next);
  }

  return (
    <Stack component="section" aria-label="Priorities" gap="xs">
      <Title order={4}>Priorities</Title>
      <Text size="sm" c="dimmed">
        Clearing a post's priority moves it from your reading list back to your inbox, unless you're done with it. This
        can't be undone.
      </Text>
      <Group gap="xs">
        <Text size="sm">Prioritized</Text>
        <DateRangePicker name="Prioritized" range={range} onChange={changeRange} />
      </Group>
      <LoadStatus
        errorTitle="Couldn't load these posts"
        error={show.error}
        isLoaded={isLoaded}
        onRetry={() => void store.show(filter)}
      />
      {isLoaded && posts.length === 0 && <Text c="dimmed">You didn't prioritize any posts on these dates.</Text>}
      {posts.length > 0 && (
        <>
          <Checkbox
            size="xs"
            className={classes.selectAll}
            label={selectedIds.length === 0 ? "Select all" : `${selectedIds.length} selected`}
            aria-label="Select all"
            checked={isAllSelected}
            indeterminate={selectedIds.length > 0 && !isAllSelected}
            onChange={() => setSelected(new Set(isAllSelected ? [] : postIds))}
          />
          <ScrollArea.Autosize mah="20rem" type="auto">
            <ul className={classes.list} aria-label="Prioritized posts">
              {posts.map((post) => (
                <PriorityRow
                  key={post.id}
                  post={post}
                  isSelected={selected.has(post.id)}
                  onToggle={() => toggle(post.id)}
                />
              ))}
            </ul>
            <ErrorAlert title="Couldn't load more posts" error={showMore.error} />
            {hasMore && (
              <Button variant="subtle" size="xs" loading={showMore.isLoading} onClick={() => void store.showMore()}>
                Show more
              </Button>
            )}
          </ScrollArea.Autosize>
          <Group>
            <Button
              variant="default"
              disabled={selectedIds.length === 0}
              loading={clear.isRunning}
              onClick={() => clear.run(selectedIds)}
            >
              {selectedIds.length === 0 ? "Clear priority" : `Clear priority of ${describePostCount(selectedIds.length)}`}
            </Button>
          </Group>
        </>
      )}
    </Stack>
  );
});
