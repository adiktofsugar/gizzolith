import { AddFeedStore, describeError, type FeedSource, PlatformStore } from "@feed-reader/core";
import {
  Alert,
  Button,
  Divider,
  FileButton,
  Group,
  Loader,
  Modal,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import type { FormEvent } from "react";
import { FeedSearchResults } from "./FeedSearchResults.tsx";
import { useService } from "./hooks.ts";

const SOURCE_NAMES: Record<FeedSource, string> = { feedly: "Feedly", "small-web": "Kagi Small Web" };
const SOURCES: FeedSource[] = ["feedly", "small-web"];
const SOURCE_CHOICES = SOURCES.map((source) => ({ value: source, label: SOURCE_NAMES[source] }));

export const AddFeedDialog = observer(function AddFeedDialog() {
  const store = useService(AddFeedStore);
  const { platform } = useService(PlatformStore);
  const { address, addedMessage, addressError, chosenFeed, error, looksLikeAddress, isWorking, source } = store;
  // A search result shows its own error and progress.
  const fieldError = chosenFeed === null ? error : null;
  const isListLoading = store.asyncStates.loadSmallWeb.isLoading;
  const isSearchedByTyping = source === "small-web";
  const isFieldWorking = isWorking && chosenFeed === null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    void store.submit();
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
        <form onSubmit={submit}>
          <Stack gap="xs">
            <TextInput
              data-autofocus
              label="Name, topic or address"
              description={isSearchedByTyping ? undefined : "If there's no feed at that address, this searches Feedly."}
              placeholder="woodworking or example.com"
              autoCapitalize="none"
              autoCorrect="off"
              value={address}
              onChange={(event) => store.setAddress(event.currentTarget.value)}
              error={fieldError !== null && describeError(fieldError)}
              rightSection={isListLoading ? <Loader size="xs" aria-label="Loading the list" /> : undefined}
            />
            <SegmentedControl
              fullWidth
              aria-label="Search in"
              data={SOURCE_CHOICES}
              value={source}
              disabled={isWorking}
              onChange={(value) => void store.setSource(value)}
            />
            {(looksLikeAddress || !isSearchedByTyping) && (
              <Group justify="flex-end">
                <Button type="submit" loading={isFieldWorking} disabled={isWorking || !address.trim()}>
                  {looksLikeAddress ? "Add" : "Search"}
                </Button>
              </Group>
            )}
          </Stack>
        </form>
        {addressError !== null && (
          <Text size="sm" c="dimmed">
            Couldn't add it as an address: {describeError(addressError)}
          </Text>
        )}
        <FeedSearchResults />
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
