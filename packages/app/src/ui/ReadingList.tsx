import { type Priority, PRIORITIES } from "@feed-reader/core";
import { Stack, Title } from "@mantine/core";
import { PRIORITY_NAMES } from "../prioritizing/priority-names.ts";
import { PostTable } from "./PostTable.tsx";

function PrioritySection({ priority }: { priority: Priority }) {
  const name = PRIORITY_NAMES[priority];
  return (
    <section aria-label={name}>
      <Title order={3} size="h4">
        {name}
      </Title>
      <PostTable filter={{ priority, unfinished: true }} emptyMessage="No posts here." />
    </section>
  );
}

/** Posts with a priority that are still to be read. */
export function ReadingList() {
  return (
    <Stack component="section" aria-label="Reading list">
      <Title order={2}>Reading list</Title>
      {PRIORITIES.map((priority) => (
        <PrioritySection key={priority} priority={priority} />
      ))}
    </Stack>
  );
}
