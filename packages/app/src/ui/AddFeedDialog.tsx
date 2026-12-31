import { AddFeedStore, describeError, PlatformStore } from "@feed-reader/core";
import { Alert, Button, Divider, FileButton, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import type { FormEvent } from "react";
import { useService } from "./hooks.ts";

export const AddFeedDialog = observer(function AddFeedDialog() {
  const store = useService(AddFeedStore);
  const { platform } = useService(PlatformStore);
  const { address, addedMessage, error, isWorking } = store;

  function addAddress(event: FormEvent): void {
    event.preventDefault();
    void store.add();
  }

  function importFile(file: File | null): void {
    if (file) void store.importOpml(file);
  }

  return (
    <Modal
      opened={store.isOpen}
      onClose={() => store.close()}
      title="Add feed"
      closeButtonProps={{ "aria-label": "Close" }}
    >
      <Stack>
        {addedMessage !== null && <Alert color="green" icon={<IconCheck />} title={addedMessage} />}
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
              onChange={(event) => store.setAddress(event.currentTarget.value)}
              error={error !== null && describeError(error)}
            />
            <Group justify="flex-end">
              <Button type="submit" loading={isWorking} disabled={!address.trim()}>
                Add
              </Button>
            </Group>
          </Stack>
        </form>
        {platform === "android" && (
          <Text size="sm" c="dimmed">
            You can also add a feed by sharing a link to Gizzolith from another app.
          </Text>
        )}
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
});
