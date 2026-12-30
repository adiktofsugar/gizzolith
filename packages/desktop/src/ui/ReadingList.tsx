import { type Priority, PRIORITIES, PostEditor } from "@feed-reader/core";
import { Button, Group, Stack, Text, Title } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useState } from "react";
import { PRIORITY_NAMES } from "../prioritizing/priority-names.ts";
import { PostSelection } from "./PostSelection.ts";
import { PostTable } from "./PostTable.tsx";
import { useReportedAction, useService } from "./hooks.ts";

const SelectionActions = observer(function SelectionActions({ selection }: { selection: PostSelection }) {
  const editor = useService(PostEditor);
  const clear = useReportedAction(() => editor.clearPriorities(selection.ids));
  if (!selection.hasPosts) return null;
  const count = selection.ids.length;
  return (
    <Group gap="xs">
      <Button variant="default" size="xs" disabled={count === 0} loading={clear.isRunning} onClick={() => clear.run()}>
        Clear priority
      </Button>
      {count === 0 && (
        <Text size="sm" c="dimmed">
          Select posts to clear their priority
        </Text>
      )}
      {count > 0 && (
        <>
          <Text size="sm">{count} selected</Text>
          <Button variant="subtle" size="xs" onClick={() => selection.clear()}>
            Deselect
          </Button>
        </>
      )}
    </Group>
  );
});

function PrioritySection({ priority, selection }: { priority: Priority; selection: PostSelection }) {
  const name = PRIORITY_NAMES[priority];
  return (
    <section aria-label={name}>
      <Title order={3} size="h4">
        {name}
      </Title>
      <PostTable filter={{ priority, unfinished: true }} emptyMessage="No posts here." selection={selection} />
    </section>
  );
}

/** Posts with a priority that are still to be read. */
export function ReadingList() {
  const [selection] = useState(() => new PostSelection());
  return (
    <Stack component="section" aria-label="Reading list">
      <Title order={2}>Reading list</Title>
      <SelectionActions selection={selection} />
      {PRIORITIES.map((priority) => (
        <PrioritySection key={priority} priority={priority} selection={selection} />
      ))}
      <SelectionActions selection={selection} />
    </Stack>
  );
}
