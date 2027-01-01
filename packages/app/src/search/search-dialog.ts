import { createSpotlight } from "@mantine/spotlight";

export const [searchDialogStore, searchDialog] = createSpotlight();

export function isSearchOpen(): boolean {
  return searchDialogStore.getState().opened;
}
