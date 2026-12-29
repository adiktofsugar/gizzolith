import { ContentQueue, LabelingStore, type Post, PostEditor } from "@feed-reader/core";
import { ActionIcon, Menu } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { useReportedAction, useService } from "./hooks.ts";

interface PostTitleMenuProps {
  post: Post;
  onCleared?: () => unknown;
  /** More menu items. */
  children?: ReactNode;
}

export const PostTitleMenu = observer(function PostTitleMenu({ post, onCleared, children }: PostTitleMenuProps) {
  const queue = useService(ContentQueue);
  const labeling = useService(LabelingStore);
  const editor = useService(PostEditor);
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const clear = useReportedAction(async () => {
    await editor.clearExcitement(post.id);
    await onCleared?.();
  });

  // Its length is part of what there is to judge.
  const canLabel = queue.stateOf(post).status === "ready";

  function startLabeling(): void {
    labeling.start([post], { address: `${pathname}${search}`, state });
    void navigate("/label");
  }

  return (
    <Menu position="bottom-end">
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" aria-label={`Options for ${post.title}`}>
          <IconDots size={16} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item disabled={!canLabel} onClick={startLabeling}>Label</Menu.Item>
        {post.excitement && <Menu.Item onClick={() => clear.run()}>Clear label</Menu.Item>}
        {children}
      </Menu.Dropdown>
    </Menu>
  );
});
