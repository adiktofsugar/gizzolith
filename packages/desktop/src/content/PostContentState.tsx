import { ContentQueue, type Post } from "@feed-reader/core";
import { ActionIcon, Group, Loader, Popover, Text } from "@mantine/core";
import { IconInfoCircle, IconRefresh } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { CONTENT_STATUS_NAMES } from "./content-status-names.ts";
import { describeWordCount } from "./word-count-text.ts";

function Failure({ post, problem }: { post: Post; problem: string | null }) {
  const queue = useService(ContentQueue);
  const retry = useReportedAction(() => queue.retry(post));
  return (
    <Group gap={2} wrap="nowrap">
      <Text size="sm" c="red">
        {CONTENT_STATUS_NAMES.failed}
      </Text>
      <Popover withArrow width="max-content">
        <Popover.Target>
          <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Why it failed: ${post.title}`}>
            <IconInfoCircle size={16} />
          </ActionIcon>
        </Popover.Target>
        <Popover.Dropdown maw="min(24rem, 90vw)">
          <Text size="sm">{problem}</Text>
        </Popover.Dropdown>
      </Popover>
      <ActionIcon
        variant="subtle"
        color="gray"
        size="sm"
        aria-label={`Try again: ${post.title}`}
        onClick={() => retry.run()}
      >
        <IconRefresh size={16} />
      </ActionIcon>
    </Group>
  );
}

/** How long a post is, or how far getting its content is. */
export const PostContentState = observer(function PostContentState({ post }: { post: Post }) {
  const queue = useService(ContentQueue);
  const { status, wordCount, problem } = queue.stateOf(post);
  if (status === "failed") return <Failure post={post} problem={problem} />;
  if (status === "ready") {
    return (
      <Text size="sm" c="dimmed">
        {describeWordCount(wordCount ?? 0)}
      </Text>
    );
  }
  return (
    <Group gap={6} wrap="nowrap">
      <Loader size={12} />
      <Text size="sm" c="dimmed">
        {CONTENT_STATUS_NAMES[status]}
      </Text>
    </Group>
  );
});
