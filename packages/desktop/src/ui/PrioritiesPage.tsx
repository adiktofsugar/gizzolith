import { type Excitement, EXCITEMENTS } from "@feed-reader/core";
import { Button, Stack, Title } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { EXCITEMENT_NAMES } from "../labeling/excitement-names.ts";
import { PostTable } from "./PostTable.tsx";

function PrioritySection({ excitement }: { excitement: Excitement }) {
  const name = EXCITEMENT_NAMES[excitement];
  return (
    <section aria-label={name}>
      <Title order={3} size="h4">
        {name}
      </Title>
      <PostTable filter={{ excitement, unfinished: true }} emptyMessage="No posts here." />
    </section>
  );
}

export function PrioritizedPosts() {
  return EXCITEMENTS.map((excitement) => <PrioritySection key={excitement} excitement={excitement} />);
}

function UnlabeledPosts() {
  const [isOpen, disclosure] = useDisclosure(false);
  const Chevron = isOpen ? IconChevronDown : IconChevronRight;
  return (
    <section aria-label="Unlabeled">
      <Button
        variant="subtle"
        color="gray"
        leftSection={<Chevron size={16} />}
        aria-expanded={isOpen}
        onClick={disclosure.toggle}
      >
        Unlabeled
      </Button>
      {isOpen && <PostTable filter={{ unlabeled: true, unfinished: true }} emptyMessage="Every post is labeled or done." />}
    </section>
  );
}

export function PrioritiesPage() {
  return (
    <Stack>
      <Title order={2}>Priorities</Title>
      <PrioritizedPosts />
      <UnlabeledPosts />
    </Stack>
  );
}
