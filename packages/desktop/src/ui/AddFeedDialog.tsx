import { describeError, FeedStore } from "@feed-reader/core";
import { Button, Divider, FileButton, Group, Modal, Stack, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { type FormEvent, useState } from "react";
import { useService } from "./service-context.ts";

interface AddFeedDialogProps {
  opened: boolean;
  onClose: () => void;
}

export function AddFeedDialog({ opened, onClose }: AddFeedDialogProps) {
  const store = useService(FeedStore);
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  async function perform(action: () => Promise<string>): Promise<void> {
    setError(null);
    setIsWorking(true);
    try {
      const message = await action();
      notifications.show({ message });
      setAddress("");
      onClose();
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setIsWorking(false);
    }
  }

  function addAddress(event: FormEvent): void {
    event.preventDefault();
    void perform(async () => {
      const feed = await store.addFeed(address);
      return `Added ${feed.title}`;
    });
  }

  function importFile(file: File | null): void {
    if (!file) return;
    void perform(async () => {
      const addedCount = await store.importOpml(await file.text());
      return addedCount === 1 ? "Added 1 feed" : `Added ${addedCount} feeds`;
    });
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Add feed">
      <Stack>
        <form onSubmit={addAddress}>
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
              error={error}
            />
            <Group justify="flex-end">
              <Button type="submit" loading={isWorking} disabled={!address.trim()}>
                Add
              </Button>
            </Group>
          </Stack>
        </form>
        <Divider label="or" />
        <FileButton onChange={importFile} accept=".opml,.xml,text/xml,text/x-opml">
          {(props) => (
            <Button {...props} variant="default" disabled={isWorking}>
              Import an OPML file
            </Button>
          )}
        </FileButton>
      </Stack>
    </Modal>
  );
}
