import { type PostDetails, PostEditor, tidyListName } from "@feed-reader/core";
import { Autocomplete, Button, Group, Stack, Textarea } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconPlus } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { type FormEvent, useState } from "react";
import { useReportedAction, useService } from "../ui/hooks.ts";
import { useSavedLists } from "./use-saved-lists.ts";

interface AddToListProps {
  post: PostDetails;
  onChange: () => unknown;
}

interface AddToListFormProps extends AddToListProps {
  onClose: () => void;
}

const AddToListForm = observer(function AddToListForm({ post, onChange, onClose }: AddToListFormProps) {
  const editor = useService(PostEditor);
  const store = useSavedLists();
  const [typedName, setTypedName] = useState("");
  const [note, setNote] = useState("");

  const name = tidyListName(typedName);
  const existing = store.findByName(name);
  const savedIds = new Set(post.savedIn.map((place) => place.listId));
  const isAlreadyThere = existing !== null && savedIds.has(existing.id);
  const newName = name && existing === null ? name : null;
  const availableLists = store.lists.filter((list) => !savedIds.has(list.id));
  const choices = availableLists.map((list) => list.name);
  if (newName !== null) choices.push(newName);

  const save = useReportedAction(async () => {
    await editor.saveToList(post.id, existing?.name ?? name, note);
    await onChange();
    onClose();
  });

  function submit(event: FormEvent): void {
    event.preventDefault();
    save.run();
  }

  return (
    <form onSubmit={submit}>
      <Stack gap="sm">
        <Autocomplete
          autoFocus
          label="List"
          placeholder="Pick a list, or name a new one"
          data={choices}
          value={typedName}
          onChange={setTypedName}
          renderOption={({ option }) => (option.value === newName ? `Create "${newName}"` : option.value)}
          error={isAlreadyThere && `This post is already in ${existing.name}`}
        />
        <Textarea
          label="Note"
          placeholder="Optional"
          autosize
          minRows={2}
          maxRows={8}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        <Group gap="xs">
          <Button type="submit" loading={save.isRunning} disabled={!name || isAlreadyThere}>
            Save
          </Button>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
        </Group>
      </Stack>
    </form>
  );
});

export function AddToList({ post, onChange }: AddToListProps) {
  const [isOpen, form] = useDisclosure(false);
  if (isOpen) return <AddToListForm post={post} onChange={onChange} onClose={form.close} />;
  return (
    <Group>
      <Button variant="default" leftSection={<IconPlus size={16} />} onClick={form.open}>
        Add to list
      </Button>
    </Group>
  );
}
