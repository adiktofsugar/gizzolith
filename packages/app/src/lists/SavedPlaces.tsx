import { type PostDetails, PostEditor, type SavedPlace } from "@feed-reader/core";
import { ActionIcon, Anchor, Button, Group, Stack, Text, Textarea } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconPencil, IconX } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { useReportedAction, useService } from "../ui/hooks.ts";
import classes from "./SavedPlaces.module.css";

interface PlaceProps {
  postId: number;
  place: SavedPlace;
  onChange: () => unknown;
}

interface NoteFormProps extends PlaceProps {
  onClose: () => void;
}

function NoteForm({ postId, place, onChange, onClose }: NoteFormProps) {
  const editor = useService(PostEditor);
  const [note, setNote] = useState(place.note ?? "");
  const save = useReportedAction(async () => {
    await editor.saveToList(postId, place.listName, note);
    await onChange();
    onClose();
  });

  function submit(event: FormEvent): void {
    event.preventDefault();
    save.run();
  }

  return (
    <form onSubmit={submit}>
      <Stack gap="xs">
        <Textarea
          autoFocus
          label={`Note in ${place.listName}`}
          autosize
          minRows={2}
          maxRows={8}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        <Group gap="xs">
          <Button type="submit" loading={save.isRunning}>
            Save
          </Button>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

function Place({ postId, place, onChange }: PlaceProps) {
  const editor = useService(PostEditor);
  const [isEditing, form] = useDisclosure(false);
  const remove = useReportedAction(async () => {
    await editor.removeFromList(postId, place.listId);
    await onChange();
  });
  if (isEditing) {
    return (
      <li>
        <NoteForm postId={postId} place={place} onChange={onChange} onClose={form.close} />
      </li>
    );
  }
  return (
    <li>
      <Group gap="xs" wrap="nowrap" align="flex-start">
        <div className={classes.place}>
          <Anchor component={Link} to={`/lists/${place.listId}`}>
            {place.listName}
          </Anchor>
          {place.note !== null && (
            <Text size="sm" className={classes.note}>
              {place.note}
            </Text>
          )}
        </div>
        <ActionIcon variant="subtle" color="gray" aria-label={`Edit note in ${place.listName}`} onClick={form.open}>
          <IconPencil size={16} />
        </ActionIcon>
        <ActionIcon
          variant="subtle"
          color="gray"
          aria-label={`Remove from ${place.listName}`}
          loading={remove.isRunning}
          onClick={() => remove.run()}
        >
          <IconX size={16} />
        </ActionIcon>
      </Group>
    </li>
  );
}

interface SavedPlacesProps {
  post: PostDetails;
  onChange: () => unknown;
}

/** The lists that a post is in, with its note in each. */
export function SavedPlaces({ post, onChange }: SavedPlacesProps) {
  if (post.savedIn.length === 0) return null;
  return (
    <ul aria-label="Saved in" className={classes.places}>
      {post.savedIn.map((place) => (
        <Place key={place.listId} postId={post.id} place={place} onChange={onChange} />
      ))}
    </ul>
  );
}
