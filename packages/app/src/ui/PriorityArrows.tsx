import { ContentQueue, type Priority, lowerPriority, type Post, PostEditor, raisePriority } from "@feed-reader/core";
import { ActionIcon } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconX } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { RowAction } from "./RowAction.tsx";
import { useReportedAction, useService } from "./hooks.ts";

interface PriorityArrowsProps {
  post: Post;
  /** In pixels. */
  size?: number;
}

export const PriorityArrows = observer(function PriorityArrows({ post, size = 22 }: PriorityArrowsProps) {
  const queue = useService(ContentQueue);
  const editor = useService(PostEditor);
  const move = useReportedAction((priority: Priority) => editor.setPriority(post.id, priority));
  const clear = useReportedAction(() => editor.clearPriorities([post.id]));

  // Its length is part of what there is to judge.
  const canPrioritize = queue.stateOf(post).status === "ready";
  const directions = [
    { name: "Raise priority", Icon: IconArrowUp, target: raisePriority(post.priority) },
    { name: "Lower priority", Icon: IconArrowDown, target: lowerPriority(post.priority) },
  ];

  return (
    <ActionIcon.Group flex="none">
      {directions.map(({ name, Icon, target }) => (
        <RowAction
          key={name}
          name={name}
          postTitle={post.title}
          variant="default"
          size={size}
          isDisabled={!canPrioritize || target === null}
          onClick={() => target && move.run(target)}
        >
          <Icon size={14} />
        </RowAction>
      ))}
      <RowAction
        name="Clear priority"
        postTitle={post.title}
        variant="default"
        size={size}
        isDisabled={post.priority === null}
        onClick={() => clear.run()}
      >
        <IconX size={14} />
      </RowAction>
    </ActionIcon.Group>
  );
});
