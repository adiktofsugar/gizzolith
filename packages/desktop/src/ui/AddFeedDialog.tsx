import { describeError, FeedStore, type Outcome } from "@feed-reader/core";
import { Button, Divider, FileButton, Group, Modal, Stack, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { observer } from "mobx-react-lite";
import { type FormEvent, useEffect, useState } from "react";
import { useService } from "./hooks.ts";

interface AddFeedDialogProps {
  opened: boolean;
  onClose: () => void;
}

export const AddFeedDialog = observer(function AddFeedDialog({ opened, onClose }: AddFeedDialogProps) {
  const store = useService(FeedStore);
  const [address, setAddress] = useState("");
  const { addFeed, importOpml } = store.asyncStates;
  const isWorking = addFeed.isLoading || importOpml.isLoading;
  const error = addFeed.error ?? importOpml.error;

  function clearErrors(): void {
    addFeed.clearError();
    importOpml.clearError();
  }

  // The store is shared, so it still has the error from last time.
  useEffect(() => {
    if (opened) clearErrors();
  }, [opened]);

  function finish<Result>(outcome: Outcome<Result>, describe: (result: Result) => string): void {
    if (!outcome.isOk) return;
    notifications.show({ message: describe(outcome.result) });
    setAddress("");
    onClose();
  }

  async function addAddress(event: FormEvent): Promise<void> {
    event.preventDefault();
    clearErrors();
    finish(await store.addFeed(address), (feed) => `Added ${feed.title}`);
  }

  async function importFile(file: File | null): Promise<void> {
    if (!file) return;
    clearErrors();
    finish(await store.importOpml(file), (addedCount) =>
      addedCount === 1 ? "Added 1 feed" : `Added ${addedCount} feeds`,
    );
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Add feed">
      <Stack>
        <form onSubmit={(event) => void addAddress(event)}>
          <Stack gap="xs">
            <TextInput
              data-autofocus
              label="Feed or website address"
              placeholder="example.com"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={address}
              onChange={(event) => setAddress(event.currentTarget.value)}
              error={error !== null && describeError(error)}
            />
            <Group justify="flex-end">
              <Button type="submit" loading={isWorking} disabled={!address.trim()}>
                Add
              </Button>
            </Group>
          </Stack>
        </form>
        <Divider label="or" />
        <FileButton onChange={(file) => void importFile(file)} accept=".opml,.xml,text/xml,text/x-opml">
          {(props) => (
            <Button {...props} variant="default" disabled={isWorking}>
              Import an OPML file
            </Button>
          )}
        </FileButton>
      </Stack>
    </Modal>
  );
});
