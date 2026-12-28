import { describeError } from "@feed-reader/core";
import type { Box, PageImage, Point, ReflowSettings } from "@feed-reader/reader-engine";
import { Alert, Button, Input, Modal, Popover, SegmentedControl, Slider, Stack, Text } from "@mantine/core";
import { useElementSize, useMergedRef } from "@mantine/hooks";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { observer } from "mobx-react-lite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useService } from "../ui/service-context.ts";
import { PageCanvas } from "./PageCanvas.tsx";
import classes from "./PdfArticle.module.css";
import { type PdfPlace, type PdfReaderStore, PdfReaderStoreFactory } from "./PdfReaderStore.ts";

// Android's baseline density; the display's scale factor accounts for the rest.
const BASE_DPI = 160;
const MAX_ORIGINAL_WIDTH = 960;
const COLUMN_CHOICES = ["1", "2", "3"];

const SLIDERS = [
  { name: "fontSize", label: "Font size", min: 0.2, max: 3, step: 0.05 },
  { name: "lineSpacing", label: "Line spacing", min: 0.8, max: 2, step: 0.1 },
  { name: "contrast", label: "Contrast", min: 0.8, max: 10, step: 0.2 },
] as const;

interface SettingsProps {
  settings: ReflowSettings;
  onChange: (changes: Partial<ReflowSettings>) => void;
}

function Settings({ settings, onChange }: SettingsProps) {
  return (
    <Popover position="bottom-end" width={300} withinPortal={false}>
      <Popover.Target>
        <Button variant="default" size="compact-sm">
          Text settings
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack>
          {SLIDERS.map(({ name, label, ...range }) => (
            <Input.Wrapper key={name} label={label}>
              <Slider
                {...range}
                thumbLabel={label}
                defaultValue={settings[name]}
                onChangeEnd={(value) => onChange({ [name]: value })}
              />
            </Input.Wrapper>
          ))}
          <Input.Wrapper label="Document columns">
            <SegmentedControl
              fullWidth
              aria-label="Document columns"
              data={COLUMN_CHOICES}
              value={`${settings.maxColumns}`}
              onChange={(value) => onChange({ maxColumns: Number(value) })}
            />
          </Input.Wrapper>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

function toImageData(image: PageImage): ImageData {
  const imageData = new ImageData(image.width, image.height);
  const rgba = imageData.data;
  for (let from = 0, to = 0; from < image.pixels.length; from += 3, to += 4) {
    rgba[to] = image.pixels[from]!;
    rgba[to + 1] = image.pixels[from + 1]!;
    rgba[to + 2] = image.pixels[from + 2]!;
    rgba[to + 3] = 255;
  }
  return imageData;
}

function pointsToPixels(box: Box, image: PageImage): Box {
  return {
    x: (box.x - image.originX) * image.zoom,
    y: (box.y - image.originY) * image.zoom,
    width: box.width * image.zoom,
    height: box.height * image.zoom,
  };
}

const OriginalPage = observer(function OriginalPage({ reader }: { reader: PdfReaderStore }) {
  const { original } = reader;
  const image = useMemo(() => original && toImageData(original.image), [original]);
  const title = original && `Page ${original.pageIndex + 1}${original.text && `: ${original.text}`}`;
  return (
    <Modal fullScreen opened={original !== null} onClose={() => reader.closeOriginal()} title={title}>
      {original && image && (
        <div className={classes.original}>
          <PageCanvas
            label="Original page"
            image={image}
            highlight={pointsToPixels(original.tapped, original.image)}
          />
        </div>
      )}
    </Modal>
  );
});

const ReflowedPage = observer(function ReflowedPage({ reader, pageIndex }: { reader: PdfReaderStore; pageIndex: number }) {
  useEffect(() => {
    reader.showPage(pageIndex);
    return () => reader.hidePage(pageIndex);
  }, [reader, pageIndex]);

  const page = reader.pages.get(pageIndex);
  const image = useMemo(
    () => (page && page.height > 0 ? new ImageData(page.pixels, page.width, page.height) : null),
    [page],
  );

  function openOriginal(point: Point): void {
    const cssWidth = Math.min(window.innerWidth, MAX_ORIGINAL_WIDTH);
    reader.openOriginal(pageIndex, point, Math.round(cssWidth * window.devicePixelRatio));
  }

  if (reader.failedPages.has(pageIndex)) return <Text c="dimmed">Page {pageIndex + 1} couldn't be shown.</Text>;
  if (reader.isPageLost(pageIndex)) {
    return <Text c="dimmed">Page {pageIndex + 1} is blank, probably because the file is damaged.</Text>;
  }
  const shape = reader.pageShape(pageIndex);
  if (shape === 0) return null;
  return (
    <div className={classes.drawnPage}>
      {image ? (
        <PageCanvas label={`Page ${pageIndex + 1}`} image={image} onTap={openOriginal} />
      ) : (
        <div style={{ aspectRatio: 1 / shape }} />
      )}
    </div>
  );
});

/** Where the top of the window is in the document, or null above it or on a page that isn't drawn. */
function findPlace(list: HTMLElement, reader: PdfReaderStore): PdfPlace | null {
  for (const element of list.querySelectorAll<HTMLElement>("[data-index]")) {
    const { top, bottom, width } = element.getBoundingClientRect();
    if (top > 0 || bottom <= 0) continue;
    const pageIndex = Number(element.dataset.index);
    const page = reader.pages.get(pageIndex);
    const point = page?.positions.toOriginal({ x: 0, y: (-top * page.width) / width });
    return point ? { pageIndex, point } : null;
  }
  return null;
}

const PdfReader = observer(function PdfReader({ reader }: { reader: PdfReaderStore }) {
  const listRef = useRef<HTMLDivElement>(null);
  const { ref: sizeRef, width } = useElementSize();
  const ref = useMergedRef(listRef, sizeRef);
  const [scrollMargin, setScrollMargin] = useState(0);
  const placeRef = useRef<PdfPlace | null>(null);
  const returnedScrollRef = useRef<number | null>(null);
  const [returningTo, setReturningTo] = useState<PdfPlace | null>(null);

  const virtualizer = useWindowVirtualizer({
    count: reader.pageCount,
    estimateSize: (pageIndex) => width * reader.pageShape(pageIndex),
    overscan: 1,
    scrollMargin,
  });
  // By default, pages above don't push the text down while scrolling up, so the text would jump.
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (page) => page.end <= window.scrollY;

  function layOutAgain(change: () => void): void {
    const place = placeRef.current;
    change();
    virtualizer.measure();
    if (!place) return;
    setReturningTo(place);
    virtualizer.scrollToIndex(place.pageIndex, { align: "start" });
  }

  useLayoutEffect(() => {
    const list = listRef.current;
    if (list) setScrollMargin(list.getBoundingClientRect().top + window.scrollY);
  }, [width]);

  useEffect(() => {
    if (width === 0) return;
    const scale = window.devicePixelRatio;
    layOutAgain(() => reader.setScreen({ width: Math.round(width * scale), dpi: Math.round(BASE_DPI * scale) }));
  }, [reader, width]);

  useEffect(() => {
    if (returningTo) return;
    function rememberPlace(): void {
      const list = listRef.current;
      if (!list) return;
      // The remembered place may be in the middle of the top line. Finding it again would give the line's start,
      // moving back a little with every settings change.
      const returnedScroll = returnedScrollRef.current;
      if (returnedScroll !== null && Math.abs(window.scrollY - returnedScroll) < 2) return;
      returnedScrollRef.current = null;
      const isAboveDocument = list.getBoundingClientRect().top > 0;
      if (isAboveDocument) placeRef.current = null;
      else placeRef.current = findPlace(list, reader) ?? placeRef.current;
    }
    window.addEventListener("scroll", rememberPlace, { passive: true });
    return () => window.removeEventListener("scroll", rememberPlace);
  }, [reader, returningTo]);

  const returnPage = returningTo && reader.pages.get(returningTo.pageIndex);
  useEffect(() => {
    if (!returningTo || !returnPage) return;
    let timer: number | undefined;
    // The virtualizer learns the page's new height after the next frame's layout.
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        const element = listRef.current?.querySelector(`[data-index="${returningTo.pageIndex}"]`);
        const point = returnPage.positions.toReflowed(returningTo.point);
        if (element && point) {
          const { top, width: shownWidth } = element.getBoundingClientRect();
          const distanceDown = (point.y * shownWidth) / returnPage.width;
          virtualizer.scrollToOffset(window.scrollY + top + distanceDown);
          returnedScrollRef.current = window.scrollY;
        }
        setReturningTo(null);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [returningTo, returnPage, virtualizer]);

  return (
    <Stack className={classes.reader}>
      <div className={classes.settings}>
        <Settings
          settings={reader.settings}
          onChange={(changes) => layOutAgain(() => reader.changeSettings(changes))}
        />
      </div>
      <div ref={ref} className={classes.pages} style={{ height: virtualizer.getTotalSize() }}>
        {width > 0 &&
          virtualizer.getVirtualItems().map((item) => (
            <div
              key={item.key}
              ref={virtualizer.measureElement}
              data-index={item.index}
              className={classes.page}
              style={{ transform: `translateY(${item.start - scrollMargin}px)` }}
            >
              <ReflowedPage reader={reader} pageIndex={item.index} />
            </div>
          ))}
      </div>
      <OriginalPage reader={reader} />
    </Stack>
  );
});

export function PdfArticle({ contents }: { contents: Uint8Array }) {
  const factory = useService(PdfReaderStoreFactory);
  const [reader, setReader] = useState<PdfReaderStore | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let isClosed = false;
    let created: PdfReaderStore | undefined;

    async function open(): Promise<void> {
      try {
        created = await factory.create(contents);
      } catch (error) {
        if (!isClosed) setProblem(describeError(error));
        return;
      }
      if (isClosed) created.close();
      else setReader(created);
    }

    void open();
    return () => {
      isClosed = true;
      created?.close();
      setReader(null);
      setProblem(null);
    };
  }, [contents, factory]);

  if (problem !== null) {
    return (
      <Alert color="yellow" title="Couldn't show this PDF">
        {problem}
      </Alert>
    );
  }
  return reader && <PdfReader reader={reader} />;
}
