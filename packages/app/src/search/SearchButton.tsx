import { type Platform, PlatformStore } from "@feed-reader/core";
import { Button, Kbd } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useService } from "../ui/hooks.ts";
import { searchDialog } from "./search-dialog.ts";

/** Null where there's rarely a keyboard. */
const SHORTCUTS: Record<Platform, string | null> = {
  android: null,
  linux: "Ctrl K",
  windows: "Ctrl K",
};

export function SearchButton() {
  const { platform } = useService(PlatformStore);
  const shortcut = SHORTCUTS[platform];
  // Opening on focus would trap keyboard users, because closing the dialog returns the focus here.
  return (
    <Button
      variant="default"
      px={8}
      aria-label="Search"
      rightSection={shortcut && <Kbd size="xs">{shortcut}</Kbd>}
      onClick={() => searchDialog.open()}
    >
      <IconSearch size={18} />
    </Button>
  );
}
