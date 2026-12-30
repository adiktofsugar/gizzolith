import { type InboxRange, InboxStore } from "@feed-reader/core";
import { Button, Group, Popover, Stack } from "@mantine/core";
import { DatePicker, type DatesRangeValue, type DateStringValue } from "@mantine/dates";
import { IconCalendar } from "@tabler/icons-react";
import { observer } from "mobx-react-lite";
import { useState } from "react";
import { useReportedAction, useService } from "./hooks.ts";

const PRESETS: { name: string; range: InboxRange }[] = [
  { name: "Last 7 days", range: { kind: "last", days: 7 } },
  { name: "Last 30 days", range: { kind: "last", days: 30 } },
  { name: "Last year", range: { kind: "last", days: 365 } },
  { name: "All time", range: { kind: "all" } },
];

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function describeRange(range: InboxRange): string {
  if (range.kind === "all") return "All time";
  if (range.kind === "last") return range.days === 365 ? "Last year" : `Last ${range.days} days`;
  // Without a time, dates would be read as UTC and could show as the day before.
  return dateFormat.formatRange(new Date(`${range.from}T00:00`), new Date(`${range.to}T00:00`));
}

type DraftDates = DatesRangeValue<DateStringValue>;

function findDates(range: InboxRange): DraftDates {
  return range.kind === "dates" ? [range.from, range.to] : [null, null];
}

/** Chooses which posts are in the inbox by when they were published. */
export const InboxRangePicker = observer(function InboxRangePicker() {
  const inbox = useService(InboxStore);
  const [isOpen, setIsOpen] = useState(false);
  const [dates, setDates] = useState<DraftDates>([null, null]);
  const change = useReportedAction((range: InboxRange) => inbox.setRange(range));
  const current = describeRange(inbox.range);

  function toggle(): void {
    setDates(findDates(inbox.range));
    setIsOpen(!isOpen);
  }

  function choose(range: InboxRange): void {
    setIsOpen(false);
    change.run(range);
  }

  function chooseDates(next: DraftDates): void {
    setDates(next);
    const [from, to] = next;
    if (from && to) choose({ kind: "dates", from, to });
  }

  return (
    <Popover opened={isOpen} onChange={setIsOpen} position="bottom-end" trapFocus>
      <Popover.Target>
        <Button
          variant="default"
          size="xs"
          leftSection={<IconCalendar size={14} />}
          aria-label={`Inbox dates: ${current}`}
          onClick={toggle}
        >
          {current}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Group align="flex-start">
          <Stack gap={4}>
            {PRESETS.map(({ name, range }) => (
              <Button
                key={name}
                variant={name === current ? "light" : "subtle"}
                size="xs"
                justify="flex-start"
                aria-pressed={name === current}
                onClick={() => choose(range)}
              >
                {name}
              </Button>
            ))}
          </Stack>
          <DatePicker type="range" allowSingleDateInRange value={dates} onChange={chooseDates} maxDate={new Date()} />
        </Group>
      </Popover.Dropdown>
    </Popover>
  );
});
