import { type Priority, PRIORITIES } from "@feed-reader/core";
import { Title } from "@mantine/core";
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

export function PrioritizedPosts() {
  return PRIORITIES.map((priority) => <PrioritySection key={priority} priority={priority} />);
}
