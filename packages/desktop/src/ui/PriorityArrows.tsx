import { ContentQueue, type Priority, lowerPriority, type Post, PostEditor, raisePriority } from "@feed-reader/core";
import { ActionIcon } from "@mantine/core";
import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useReportedAction, useService } from "./hooks.ts";

export const PriorityArrows = observer(function PriorityArrows({ post }: { post: Post }) {
  const queue = useService(ContentQueue);
  const editor = useService(PostEditor);
  const move = useReportedAction((priority: Priority) => editor.setPriority(post.id, priority));

  // Its length is part of what there is to judge.
  const canPrioritize = queue.stateOf(post).status === "ready";
  const directions = [
    { name: "Raise priority", Icon: IconArrowUp, target: raisePriority(post.priority) },
    { name: "Lower priority", Icon: IconArrowDown, target: lowerPriority(post.priority) },
  ];

  return (
    <ActionIcon.Group flex="none">
      {directions.map(({ name, Icon, target }) => (
        <ActionIcon
          key={name}
          variant="default"
          size={22}
          aria-label={`${name}: ${post.title}`}
          disabled={!canPrioritize || target === null}
          onClick={() => target && move.run(target)}
        >
          <Icon size={14} />
        </ActionIcon>
      ))}
    </ActionIcon.Group>
  );
});
