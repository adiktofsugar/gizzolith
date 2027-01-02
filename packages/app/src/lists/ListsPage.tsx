import { type SavedList, SavedListStore } from "@feed-reader/core";
import { ActionIcon, Anchor, Button, Group, Modal, Stack, Text, Title } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { Link } from "react-router";
import { ErrorAlert } from "../ui/ErrorAlert.tsx";
import { useService } from "../ui/hooks.ts";
import { LoadStatus } from "../ui/LoadStatus.tsx";
import { describePostCount } from "../ui/post-count-text.ts";
import tableClasses from "../ui/PostTable.module.css";
import { useClearedErrors } from "../ui/use-cleared-errors.ts";
import { ListNameForm } from "./ListNameForm.tsx";
import { useSavedLists } from "./use-saved-lists.ts";

interface DeleteButtonProps {
  list: SavedList;
  onDelete: () => void;
}

function DeleteButton({ list, onDelete }: DeleteButtonProps) {
  const [isConfirming, dialog] = useDisclosure(false);

  function confirm(): void {
    dialog.close();
    onDelete();
  }

  return (
    <>
      <ActionIcon variant="subtle" color="red" aria-label={`Delete ${list.name}`} onClick={dialog.open}>
        <IconTrash size={18} />
      </ActionIcon>
      <Modal opened={isConfirming} onClose={dialog.close} title={`Delete ${list.name}?`}>
        <Stack>
          <Text>The posts in it are kept, but not the notes you saved with them.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={dialog.close}>
              Cancel
            </Button>
            <Button color="red" onClick={confirm}>
              Delete
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

const ListRow = observer(function ListRow({ list }: { list: SavedList }) {
  const store = useService(SavedListStore);
  const [isRenaming, form] = useDisclosure(false);
  if (isRenaming) {
    return (
      <li className={tableClasses.row}>
        <ListNameForm
          initialName={list.name}
          saving={store.asyncStates.rename}
          save={(name) => store.rename(list.id, name)}
          onClose={form.close}
        />
      </li>
    );
  }
  return (
    <li className={tableClasses.row}>
      <Group gap="xs" wrap="nowrap">
        <Anchor component={Link} to={`/lists/${list.id}`} className={tableClasses.title}>
          {list.name}
        </Anchor>
        <Text size="sm" c="dimmed">
          {describePostCount(list.postCount)}
        </Text>
        <ActionIcon variant="subtle" color="gray" aria-label={`Rename ${list.name}`} onClick={form.open}>
          <IconPencil size={18} />
        </ActionIcon>
        <DeleteButton list={list} onDelete={() => void store.delete(list.id)} />
      </Group>
    </li>
  );
});

export const ListsPage = observer(function ListsPage() {
  const store = useSavedLists();
  const [isCreating, form] = useDisclosure(false);
  const { load, create, delete: deleting } = store.asyncStates;
  useClearedErrors([deleting]);

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Lists</Title>
        <Button leftSection={<IconPlus size={16} />} disabled={isCreating} onClick={form.open}>
          New list
        </Button>
      </Group>
      {isCreating && <ListNameForm saving={create} save={(name) => store.create(name)} onClose={form.close} />}
      <LoadStatus
        errorTitle="Couldn't load your lists"
        error={load.error}
        isLoaded={store.isLoaded}
        onRetry={() => void store.load()}
      />
      <ErrorAlert title="Couldn't delete the list" error={deleting.error} />
      {store.isLoaded && store.lists.length === 0 && (
        <Text c="dimmed">Lists keep posts you want to find again. You can add a post to one at its end.</Text>
      )}
      <ul className={tableClasses.list}>
        {store.lists.map((list) => (
          <ListRow key={list.id} list={list} />
        ))}
      </ul>
    </Stack>
  );
});
