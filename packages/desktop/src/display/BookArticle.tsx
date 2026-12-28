import { EXTERNAL_OPENER } from "@feed-reader/core";
import type { Point } from "@feed-reader/reader-engine";
import { Button, Group, Input, SimpleGrid, Slider, Stack, Text } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { useEffect, useMemo, useRef, useState } from "react";
import { useService } from "../ui/service-context.ts";
import { useReportedAction } from "../ui/use-reported-action.ts";
import classes from "./BookArticle.module.css";
import { type BookReaderStore, BookReaderStoreFactory, type BookSettings } from "./BookReaderStore.ts";
import { PageCanvas } from "./PageCanvas.tsx";
import { PageTurner } from "./PageTurner.tsx";

const SLIDERS: { name: keyof BookSettings; label: string; min: number; max: number; step: number }[] = [
  { name: "fontSize", label: "Font size", min: 12, max: 40, step: 1 },
  { name: "margin", label: "Margin", min: 0, max: 80, step: 4 },
  { name: "lineSpacing", label: "Line spacing", min: 80, max: 160, step: 5 },
];

const Controls = observer(function Controls({ reader }: { reader: BookReaderStore }) {
  return (
    <SimpleGrid cols={3}>
      {SLIDERS.map(({ name, label, ...range }) => (
        <Input.Wrapper key={name} label={label}>
          <Slider
            {...range}
            thumbLabel={label}
            defaultValue={reader.settings[name]}
            onChangeEnd={(value) => reader.changeSettings({ [name]: value })}
          />
        </Input.Wrapper>
      ))}
    </SimpleGrid>
  );
});

const Page = observer(function Page({ reader, onTurn }: { reader: BookReaderStore; onTurn: (index: number) => void }) {
  const external = useService(EXTERNAL_OPENER);
  const { ref, width, height } = useElementSize();

  useEffect(() => {
    if (width > 0) reader.setScreen({ width, height, scale: window.devicePixelRatio });
  }, [reader, width, height]);

  const { page } = reader;
  const image = useMemo(() => page && new ImageData(page.pixels, page.width, page.height), [page]);

  function handleTap(point: Point): void {
    if (!page) return;
    const address = reader.linkAt(point);
    if (address?.startsWith("#")) reader.followLink(address);
    else if (address) external.open(address);
    else if (point.x < page.width / 3) onTurn(reader.pageIndex - 1);
    else if (point.x > (page.width * 2) / 3) onTurn(reader.pageIndex + 1);
  }

  return (
    <div ref={ref} className={classes.page}>
      {image && <PageCanvas label="Article page" image={image} highlight={null} onTap={handleTap} />}
    </div>
  );
});

const BookReader = observer(function BookReader({ reader }: { reader: BookReaderStore }) {
  const readerRef = useRef<HTMLDivElement>(null);

  function turnTo(pageIndex: number): void {
    reader.goToPage(pageIndex);
    readerRef.current?.scrollIntoView();
  }

  return (
    <Stack className={classes.reader}>
      <Controls reader={reader} />
      <Stack gap="xs" ref={readerRef}>
        <Page reader={reader} onTurn={turnTo} />
        <Group justify="space-between">
          <PageTurner pageIndex={reader.pageIndex} pageCount={reader.pageCount} onTurn={turnTo} />
          {reader.trail.length > 0 && (
            <Button variant="light" onClick={() => reader.returnFromLink()}>
              Back to where you were
            </Button>
          )}
        </Group>
      </Stack>
    </Stack>
  );
});

/** `html` must already be cleaned. */
export function BookArticle({ html }: { html: string }) {
  const factory = useService(BookReaderStoreFactory);
  const [reader, setReader] = useState<BookReaderStore | null>(null);
  const { run: start } = useReportedAction(async (signal: AbortSignal) => {
    const created = await factory.create(html);
    if (signal.aborted) {
      created.close();
      return;
    }
    signal.addEventListener("abort", () => created.close());
    setReader(created);
  });

  useEffect(() => {
    const controller = new AbortController();
    start(controller.signal);
    return () => {
      controller.abort();
      setReader(null);
    };
    // `start` is a new function each render.
  }, [html, factory]);

  if (!reader) return <Text c="dimmed">Preparing pages...</Text>;
  return <BookReader reader={reader} />;
}
