import { LabelingStore, type Post, PostEditor } from "@feed-reader/core";
import { ActionIcon, Menu } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import { useLocation, useNavigate } from "react-router";
import { useReportedAction, useService } from "./hooks.ts";

interface PostTitleMenuProps {
  post: Post;
  onCleared?: () => unknown;
}

export function PostTitleMenu({ post, onCleared }: PostTitleMenuProps) {
  const labeling = useService(LabelingStore);
  const editor = useService(PostEditor);
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const clear = useReportedAction(async () => {
    await editor.clearExcitement(post.id);
    await onCleared?.();
  });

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
        <Menu.Item onClick={startLabeling}>Label</Menu.Item>
        {post.excitement && <Menu.Item onClick={() => clear.run()}>Clear label</Menu.Item>}
      </Menu.Dropdown>
    </Menu>
  );
}
