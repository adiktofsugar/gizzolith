import type { DateRange } from "@feed-reader/core";
import { Button, Group, Popover, Stack } from "@mantine/core";
import { DatePicker, type DatesRangeValue, type DateStringValue } from "@mantine/dates";
import { IconCalendar } from "@tabler/icons-react";
import { useState } from "react";

const PRESETS: { name: string; range: DateRange }[] = [
  { name: "Last 7 days", range: { kind: "last", days: 7 } },
  { name: "Last 30 days", range: { kind: "last", days: 30 } },
  { name: "Last year", range: { kind: "last", days: 365 } },
  { name: "All time", range: { kind: "all" } },
];

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function describeRange(range: DateRange): string {
  if (range.kind === "all") return "All time";
  if (range.kind === "last") return range.days === 365 ? "Last year" : `Last ${range.days} days`;
  // Without a time, dates would be read as UTC and could show as the day before.
  return dateFormat.formatRange(new Date(`${range.from}T00:00`), new Date(`${range.to}T00:00`));
}

type DraftDates = DatesRangeValue<DateStringValue>;

function findDates(range: DateRange): DraftDates {
  return range.kind === "dates" ? [range.from, range.to] : [null, null];
}

interface DateRangePickerProps {
  /** What the dates are of, for screen readers. */
  name: string;
  range: DateRange;
  onChange: (range: DateRange) => void;
}

export function DateRangePicker({ name, range: currentRange, onChange }: DateRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [dates, setDates] = useState<DraftDates>([null, null]);
  const current = describeRange(currentRange);

  function toggle(): void {
    setDates(findDates(currentRange));
    setIsOpen(!isOpen);
  }

  function choose(range: DateRange): void {
    setIsOpen(false);
    onChange(range);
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
          aria-label={`${name}: ${current}`}
          onClick={toggle}
        >
          {current}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Group align="flex-start">
          <Stack gap={4}>
            {PRESETS.map(({ name: presetName, range }) => (
              <Button
                key={presetName}
                variant={presetName === current ? "light" : "subtle"}
                size="xs"
                justify="flex-start"
                aria-pressed={presetName === current}
                onClick={() => choose(range)}
              >
                {presetName}
              </Button>
            ))}
          </Stack>
          <DatePicker type="range" allowSingleDateInRange value={dates} onChange={chooseDates} maxDate={new Date()} />
        </Group>
      </Popover.Dropdown>
    </Popover>
  );
}
