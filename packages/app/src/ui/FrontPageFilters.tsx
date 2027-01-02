import { FeedStore, FrontPageFilterStore, type Priority, PRIORITIES } from "@feed-reader/core";
import { ActionIcon, Button, Chip, Collapse, Group, Select, Switch, Tooltip } from "@mantine/core";
import { useInViewport } from "@mantine/hooks";
import { IconFilter, IconFilterFilled } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { type ReactNode, useId, useState } from "react";
import { useSavedLists } from "../lists/use-saved-lists.ts";
import { PRIORITY_NAMES } from "../prioritizing/priority-names.ts";
import { ErrorAlert } from "./ErrorAlert.tsx";
import classes from "./FrontPageFilters.module.css";
import { useService } from "./hooks.ts";

function readId(value: string | null): number | null {
  return value === null ? null : Number(value);
}

function writeId(id: number | null): string | null {
  return id === null ? null : String(id);
}

const FilterChoices = observer(function FilterChoices() {
  const filters = useService(FrontPageFilterStore);
  const { feeds } = useService(FeedStore);
  const savedLists = useSavedLists();
  const { load } = savedLists.asyncStates;
  const feedOptions = feeds.map((feed) => ({ value: String(feed.id), label: feed.title }));
  const listOptions = savedLists.lists.map((list) => ({ value: String(list.id), label: list.name }));

  return (
    <>
      <div className={classes.filters}>
        <Group gap={4} role="group" aria-label="Priority">
          <Chip.Group
            multiple
            value={filters.priorities}
            onChange={(priorities) => filters.setPriorities(priorities as Priority[])}
          >
            {PRIORITIES.map((priority) => (
              <Chip key={priority} value={priority} size="xs">
                {PRIORITY_NAMES[priority]}
              </Chip>
            ))}
          </Chip.Group>
        </Group>
        <Select
          className={classes.choice}
          size="xs"
          aria-label="Feed"
          placeholder="Any feed"
          searchable
          clearable
          nothingFoundMessage="No feeds found"
          data={feedOptions}
          value={writeId(filters.feedId)}
          onChange={(value) => filters.setFeed(readId(value))}
        />
        <Select
          className={classes.choice}
          size="xs"
          aria-label="List"
          placeholder="Any list"
          searchable
          clearable
          nothingFoundMessage="No lists found"
          data={listOptions}
          value={writeId(filters.listId)}
          onChange={(value) => filters.setList(readId(value))}
        />
        <Switch
          size="xs"
          label="Show done"
          checked={filters.showsDone}
          onChange={(event) => filters.setShowsDone(event.currentTarget.checked)}
        />
        <Button
          className={classes.clear}
          size="compact-xs"
          variant="subtle"
          disabled={!filters.isActive}
          onClick={() => filters.clear()}
        >
          Clear
        </Button>
      </div>
      <ErrorAlert title="Couldn't load your lists" error={load.error} onRetry={() => void savedLists.load()} />
    </>
  );
});

interface FrontPageFiltersProps {
  /** Shown in the middle of the line that the filters open under. */
  children: ReactNode;
}

/** Its parent has to be as tall as the page, since that's how far the button and the filters can follow. */
export const FrontPageFilters = observer(function FrontPageFilters({ children }: FrontPageFiltersProps) {
  const { isActive } = useService(FrontPageFilterStore);
  // Coming back to a filtered page should show why some posts are missing.
  const [isOpen, setIsOpen] = useState(isActive);
  /** Whether the filters follow the page. They only do when opened from further down, or they'd always be in the way. */
  const [isPinned, setIsPinned] = useState(false);
  const { ref: line, inViewport: isLineVisible } = useInViewport<HTMLDivElement>();
  const filtersId = useId();
  const isShown = isOpen && (isPinned || isLineVisible);
  const Icon = isActive ? IconFilterFilled : IconFilter;

  function toggle(): void {
    if (isShown) {
      setIsOpen(false);
      return;
    }
    setIsPinned(!isLineVisible);
    setIsOpen(true);
  }

  return (
    <>
      <div className={classes.toggle}>
        <Tooltip label={isShown ? "Hide filters" : "Show filters"}>
          <ActionIcon
            className={classes.button}
            variant="subtle"
            color={isActive ? undefined : "gray"}
            data-floating={!isLineVisible || undefined}
            aria-label={isActive ? "Filters (active)" : "Filters"}
            aria-expanded={isShown}
            aria-controls={filtersId}
            onClick={toggle}
          >
            <Icon size={18} />
          </ActionIcon>
        </Tooltip>
      </div>
      <div ref={line} className={classes.line}>
        {children}
      </div>
      <div className={classes.pane} data-pinned={isPinned || undefined}>
        <Collapse id={filtersId} expanded={isOpen}>
          <FilterChoices />
        </Collapse>
      </div>
    </>
  );
});
