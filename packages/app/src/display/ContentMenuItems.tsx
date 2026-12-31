import type { ContentSource } from "@feed-reader/core";
import { Menu } from "@mantine/core";
import { observer } from "mobx-react-lite";
import type { DisplayStore } from "./DisplayStore.ts";

const SOURCE_ACTIONS: [source: ContentSource, name: string][] = [
  ["feed", "Use feed content"],
  ["site", "Use site content"],
];

export const ContentMenuItems = observer(function ContentMenuItems({ store }: { store: DisplayStore }) {
  return (
    <>
      {SOURCE_ACTIONS.map(([source, name]) => {
        const isCurrent = store.state?.source === source;
        const isAvailable = store.sources.includes(source);
        return (
          <Menu.Item key={source} disabled={isCurrent || !isAvailable} onClick={() => void store.useSource(source)}>
            {name}
          </Menu.Item>
        );
      })}
      <Menu.Item onClick={() => void store.recalculate()}>Recalculate content</Menu.Item>
    </>
  );
});
