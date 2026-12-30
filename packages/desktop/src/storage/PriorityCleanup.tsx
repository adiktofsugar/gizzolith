import { FeedStore, PriorityCleanupStore, type PriorityRange } from "@feed-reader/core";
import { Anchor, Button, Group, ScrollArea, Select, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { PRIORITY_NAMES } from "../prioritizing/priority-names.ts";
import classes from "../ui/PostTable.module.css";
import { useReportedAction, useService } from "../ui/hooks.ts";

const RANGES: { value: PriorityRange; label: string }[] = [
  { value: "day", label: "Past day" },
  { value: "week", label: "Past week" },
  { value: "month", label: "Past month" },
  { value: "all", label: "All time" },
];

export const PriorityCleanup = observer(function PriorityCleanup() {
  const store = useService(PriorityCleanupStore);
  const { revision } = useService(FeedStore);
  const [range, setRange] = useState<PriorityRange>("week");
  const load = useReportedAction((next: PriorityRange) => store.load(next));
  const clear = useReportedAction(() => store.clear());

  useEffect(() => {
    load.run(range);
    // `load` is a new object each render.
  }, [range, revision]);

  const { posts, total } = store;
  const unlistedCount = total - posts.length;
  return (
    <Stack component="section" aria-label="Priorities" gap="xs">
      <Title order={4}>Priorities</Title>
      <Text size="sm" c="dimmed">
        Clearing a post's priority moves it from your reading list back to your inbox, unless you're done with it. This
        can't be undone.
      </Text>
      <Select
        label="Prioritized in the"
        data={RANGES}
        value={range}
        allowDeselect={false}
        onChange={(next) => next && setRange(next)}
        maw="12rem"
      />
      {store.isLoaded && total === 0 && <Text c="dimmed">You didn't prioritize any posts in this time.</Text>}
      {total > 0 && (
        <ScrollArea.Autosize mah="20rem" type="auto">
          <ul className={classes.list} aria-label="Priorities to clear">
            {posts.map((post) => (
              <li key={post.id} className={classes.row}>
                <Group justify="space-between" wrap="nowrap" pr="md">
                  <div>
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
            ))}
          </ul>
          {unlistedCount > 0 && <Text c="dimmed">And {unlistedCount.toLocaleString()} more</Text>}
        </ScrollArea.Autosize>
      )}
      <Group>
        <Button
          variant="default"
          // While another range loads, the list doesn't match the one that's chosen.
          disabled={total === 0 || load.isRunning}
          loading={clear.isRunning}
          onClick={() => clear.run()}
        >
          {total === 1 ? "Clear 1 priority" : `Clear ${total.toLocaleString()} priorities`}
        </Button>
      </Group>
    </Stack>
  );
});
