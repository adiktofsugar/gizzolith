import { normalizeTags, type PostDetails, PostEditor } from "@feed-reader/core";
import { TagsInput } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useState } from "react";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { useTags } from "../ui/use-tags.ts";
import classes from "./DisplayPage.module.css";

/** Saves as tags are added and removed, suggesting ones already in use. */
export const TagEditor = observer(function TagEditor({ post }: { post: PostDetails }) {
  const editor = useService(PostEditor);
  const { tags: usedTags } = useTags();
  const [tags, setTags] = useState(post.tags);
  const save = useReportedAction(async (changed: string[]) => {
    setTags(changed);
    try {
      await editor.setTags(post.id, changed);
    } catch (error) {
      setTags(tags);
      throw error;
    }
  });
  return (
    <TagsInput
      aria-label="Tags"
      placeholder={tags.length === 0 ? "Add tags" : undefined}
      size="sm"
      flex={1}
      classNames={{ input: classes.tags }}
      data={usedTags.map((tag) => tag.name)}
      value={tags}
      onChange={(typed) => save.run(normalizeTags(typed))}
    />
  );
});
