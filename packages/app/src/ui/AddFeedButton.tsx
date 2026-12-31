import { AddFeedStore } from "@feed-reader/core";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useService } from "./hooks.ts";

export function AddFeedButton() {
  const addFeed = useService(AddFeedStore);
  return (
    <Button leftSection={<IconPlus size={16} />} onClick={() => addFeed.open()}>
      Add feed
    </Button>
  );
}
