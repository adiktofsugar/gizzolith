import type { ContentSource } from "@feed-reader/core";
import { Menu } from "@mantine/core";
import { observer } from "mobx-react-lite";
import { useReportedAction } from "../ui/hooks.ts";
import type { DisplayStore } from "./DisplayStore.ts";

const SOURCE_ACTIONS: [source: ContentSource, name: string][] = [
  ["feed", "Use feed content"],
  ["site", "Use site content"],
];

export const ContentMenuItems = observer(function ContentMenuItems({ store }: { store: DisplayStore }) {
  const choose = useReportedAction((source: ContentSource) => store.useSource(source));
  const recalculate = useReportedAction(() => store.recalculate());
  return (
    <>
      {SOURCE_ACTIONS.map(([source, name]) => {
        const isCurrent = store.state?.source === source;
        const isAvailable = store.sources.includes(source);
        return (
          <Menu.Item key={source} disabled={isCurrent || !isAvailable} onClick={() => choose.run(source)}>
            {name}
          </Menu.Item>
        );
      })}
      <Menu.Item onClick={() => recalculate.run()}>Recalculate content</Menu.Item>
    </>
  );
});
