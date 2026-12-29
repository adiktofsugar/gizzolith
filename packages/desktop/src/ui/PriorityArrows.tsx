import { ContentQueue, type Excitement, lowerExcitement, type Post, PostEditor, raiseExcitement } from "@feed-reader/core";
import { ActionIcon } from "@mantine/core";
import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useReportedAction, useService } from "./hooks.ts";

export const PriorityArrows = observer(function PriorityArrows({ post }: { post: Post }) {
  const queue = useService(ContentQueue);
  const editor = useService(PostEditor);
  const move = useReportedAction((excitement: Excitement) => editor.setExcitement(post.id, excitement));

  // Its length is part of what there is to judge.
  const canLabel = queue.stateOf(post).status === "ready";
  const directions = [
    { name: "Raise priority", Icon: IconArrowUp, target: raiseExcitement(post.excitement) },
    { name: "Lower priority", Icon: IconArrowDown, target: lowerExcitement(post.excitement) },
  ];

  return (
    <ActionIcon.Group flex="none">
      {directions.map(({ name, Icon, target }) => (
        <ActionIcon
          key={name}
          variant="default"
          size={22}
          aria-label={`${name}: ${post.title}`}
          disabled={!canLabel || target === null}
          onClick={() => target && move.run(target)}
        >
          <Icon size={14} />
        </ActionIcon>
      ))}
    </ActionIcon.Group>
  );
});
