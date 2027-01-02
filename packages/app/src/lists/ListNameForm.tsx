import { type AsyncState, describeError, type Outcome } from "@feed-reader/core";
import { Button, Group, TextInput } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { type FormEvent, useEffect, useState } from "react";

interface ListNameFormProps {
  initialName?: string;
  saving: AsyncState;
  save: (name: string) => Promise<Outcome<void>>;
  onClose: () => void;
}

export const ListNameForm = observer(function ListNameForm({ initialName = "", saving, save, onClose }: ListNameFormProps) {
  const [name, setName] = useState(initialName);
  // The state is shared with every other list, so an error from one shouldn't show up in the next.
  useEffect(() => () => saving.clearError(), [saving]);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const outcome = await save(name);
    if (outcome.isOk) onClose();
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <Group gap="xs" align="flex-end">
        <TextInput
          autoFocus
          label="List name"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          error={saving.error !== null && describeError(saving.error)}
        />
        <Button type="submit" loading={saving.isLoading} disabled={!name.trim()}>
          Save
        </Button>
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
      </Group>
    </form>
  );
});
