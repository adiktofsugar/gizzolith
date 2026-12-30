import { type Post, PostEditor } from "@feed-reader/core";
import { Button, type ButtonProps, Tooltip } from "@mantine/core";
import { IconArrowBackUp, IconCheck } from "@tabler/icons-react";
import { useReportedAction, useService } from "./hooks.ts";

interface DoneButtonProps {
  post: Post;
  size: ButtonProps["size"];
  onDone?: () => unknown;
  onNotDone?: () => unknown;
}

/** Puts a post away, so it leaves the inbox and the reading list, or brings it back. */
export function DoneButton({ post, size, onDone, onNotDone }: DoneButtonProps) {
  const editor = useService(PostEditor);
  const isDone = post.doneAt !== null;
  const toggle = useReportedAction(async () => {
    if (isDone) {
      await editor.markNotDone(post.id);
      await onNotDone?.();
    } else {
      await editor.markDone(post.id);
      await onDone?.();
    }
  });
  const Icon = isDone ? IconArrowBackUp : IconCheck;
  const name = isDone ? "Not done" : "Done";
  return (
    <Tooltip label={isDone ? "Put it back in your lists" : "Put it away for good"}>
      <Button
        variant="default"
        size={size}
        leftSection={<Icon size={14} />}
        loading={toggle.isRunning}
        aria-label={`${name}: ${post.title}`}
        onClick={() => toggle.run()}
        flex="none"
      >
        {name}
      </Button>
    </Tooltip>
  );
}
