import { describeError, DisplayStore } from "@feed-reader/core";
import type { Box, PageImage, Point } from "@feed-reader/reader-engine";
import { ActionIcon, Alert, Group, Modal, Stack, Text, UnstyledButton } from "@mantine/core";
import { useElementSize, useMergedRef } from "@mantine/hooks";
import { IconPointerSearch } from "@tabler/icons-react";
import { useWindowVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { observer } from "mobx-react-lite";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LinkOpener } from "../platform/LinkOpener.ts";
import { useService } from "../ui/hooks.ts";
import { type ArticleScale, ELEMENT_SCALE } from "./ArticleScrollTracker.ts";
import { PageCanvas, placeOnImage } from "./PageCanvas.tsx";
import classes from "./PdfArticle.module.css";
import { type PdfPlace, type PdfReaderStore, PdfReaderStoreFactory } from "@feed-reader/core/pdf";
import { PdfSettings } from "./PdfSettings.tsx";
import { describeReference, type OpenReference, ReferenceDrawer } from "./ReferenceDrawer.tsx";
import { HEADER_HEIGHT } from "./header-height.ts";
import { useArticleScrollTracker } from "./use-article-scroll-tracker.ts";

// Android's baseline density; the display's scale factor accounts for the rest.
const BASE_DPI = 160;
const MAX_ORIGINAL_WIDTH = 960;

interface PeekToggleProps {
  isPeeking: boolean;
  onChange: (isPeeking: boolean) => void;
}

function PeekToggle({ isPeeking, onChange }: PeekToggleProps) {
  return (
    <ActionIcon
      variant={isPeeking ? "filled" : "default"}
      size="lg"
      aria-label="Peek at original"
      aria-pressed={isPeeking}
      title="Peek at original: tap the text to see that spot on the original page"
      onClick={() => onChange(!isPeeking)}
    >
      <IconPointerSearch size={20} />
    </ActionIcon>
  );
}

/** In physical pixels. */
function originalImageWidth(): number {
  const cssWidth = Math.min(window.innerWidth, MAX_ORIGINAL_WIDTH);
  return Math.round(cssWidth * window.devicePixelRatio);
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
  const title = original && `Page ${original.pageIndex + 1}${original.description && `: ${original.description}`}`;
  return (
    <Modal fullScreen opened={original !== null} onClose={() => reader.closeOriginal()} title={title}>
      {original && image && (
        <div className={classes.original}>
          <PageCanvas
            label="Original page"
            image={image}
            highlight={pointsToPixels(original.highlight, original.image)}
          />
        </div>
      )}
    </Modal>
  );
});

interface PageLinksProps {
  reader: PdfReaderStore;
  pageIndex: number;
  image: ImageData;
  onOpen: (reference: OpenReference) => void;
}

/** The page is only a picture, so what can be tapped on it needs buttons on top. */
const PageLinks = observer(function PageLinks({ reader, pageIndex, image, onOpen }: PageLinksProps) {
  const external = useService(LinkOpener);
  const webLinks = reader.webLinksOn(pageIndex).flatMap(({ url, boxes }) =>
    boxes.map((box) => (
      <UnstyledButton
        key={`${url} ${box.x},${box.y}`}
        className={classes.webLink}
        style={placeOnImage(box, image)}
        aria-label={`Open ${url}`}
        onClick={() => external.open(url)}
      />
    )),
  );
  const marks = reader.marksOn(pageIndex).flatMap(({ mention, targetIndex, boxes }) =>
    boxes.map((box) => (
      <UnstyledButton
        key={`${box.x},${box.y}`}
        className={classes.mark}
        style={placeOnImage(box, image)}
        data-has-neighbors={mention.marks.length > 1 || undefined}
        aria-label={describeReference({ mention, targetIndex })}
        onClick={() => onOpen({ mention, targetIndex })}
      />
    )),
  );
  return (
    <>
      {webLinks}
      {marks}
    </>
  );
});

interface ReflowedPageProps {
  reader: PdfReaderStore;
  pageIndex: number;
  isPeeking: boolean;
  onOpenReference: (reference: OpenReference) => void;
}

const ReflowedPage = observer(function ReflowedPage(props: ReflowedPageProps) {
  const { reader, pageIndex, isPeeking, onOpenReference } = props;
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
    reader.openOriginal(pageIndex, point, originalImageWidth());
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
        <PageCanvas label={`Page ${pageIndex + 1}`} image={image} onTap={isPeeking ? openOriginal : undefined}>
          {!isPeeking && (
            <PageLinks reader={reader} pageIndex={pageIndex} image={image} onOpen={onOpenReference} />
          )}
        </PageCanvas>
      ) : (
        <div data-loading style={{ aspectRatio: 1 / shape }} />
      )}
    </div>
  );
});

function measurePagesRead(list: HTMLElement, pageCount: number): number {
  let pagesRead = 0;
  for (const element of list.querySelectorAll<HTMLElement>("[data-index]")) {
    const share = ELEMENT_SCALE.measure(element);
    if (share > 0) pagesRead = Math.max(pagesRead, Number(element.dataset.index) + share);
  }
  return pagesRead / pageCount;
}

type PageVirtualizer = Virtualizer<Window, Element>;

function findPagesScrollTop(list: HTMLElement, virtualizer: PageVirtualizer, fraction: number): number {
  const pageCount = virtualizer.options.count;
  const pagesRead = fraction * pageCount;
  const pageIndex = Math.min(Math.floor(pagesRead), pageCount - 1);
  // The cache is out of date between a page changing height and the next render. This updates it.
  virtualizer.getTotalSize();
  const page = virtualizer.measurementsCache[pageIndex];
  if (!page) return window.scrollY;
  const shareOfPage = pagesRead - pageIndex;
  const distanceDown = page.start - virtualizer.options.scrollMargin + page.size * shareOfPage;
  const listTop = window.scrollY + list.getBoundingClientRect().top;
  return listTop + distanceDown - window.innerHeight;
}

/** Where the document meets the bottom of the header, or null above it or on a page that isn't drawn. */
function findPlace(list: HTMLElement, reader: PdfReaderStore): PdfPlace | null {
  for (const element of list.querySelectorAll<HTMLElement>("[data-index]")) {
    const { top, bottom, width } = element.getBoundingClientRect();
    if (top > HEADER_HEIGHT || bottom <= HEADER_HEIGHT) continue;
    const hiddenHeight = HEADER_HEIGHT - top;
    const pageIndex = Number(element.dataset.index);
    const page = reader.pages.get(pageIndex);
    const point = page?.positions.toOriginal({ x: 0, y: (hiddenHeight * page.width) / width });
    return point ? { pageIndex, point } : null;
  }
  return null;
}

interface PdfReaderProps {
  reader: PdfReaderStore;
}

const PdfReader = observer(function PdfReader({ reader }: PdfReaderProps) {
  const store = useService(DisplayStore);
  const listRef = useRef<HTMLDivElement>(null);
  const { ref: sizeRef, width } = useElementSize();
  const ref = useMergedRef(listRef, sizeRef);
  const [scrollMargin, setScrollMargin] = useState(0);
  const placeRef = useRef<PdfPlace | null>(null);
  const returnedScrollRef = useRef<number | null>(null);
  const [returningTo, setReturningTo] = useState<PdfPlace | null>(null);
  const [isPeeking, setIsPeeking] = useState(false);
  const [reference, setReference] = useState<OpenReference | null>(null);
  const [isReferenceOpen, setIsReferenceOpen] = useState(false);

  function openReference(opened: OpenReference): void {
    setReference(opened);
    setIsReferenceOpen(true);
  }

  function seeOriginalTarget(shown: OpenReference): void {
    const target = shown.mention.targets[shown.targetIndex];
    if (!target) return;
    setIsReferenceOpen(false);
    reader.openOriginalTarget(target, describeReference(shown), originalImageWidth());
  }

  const virtualizer = useWindowVirtualizer({
    count: reader.pageCount,
    estimateSize: (pageIndex) => width * reader.pageShape(pageIndex),
    overscan: 1,
    scrollMargin,
  });
  // By default, pages above don't push the text down while scrolling up, so the text would jump.
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (page) => page.end <= window.scrollY;

  // Counted in pages because the height of those not drawn yet is a guess.
  const scale = useMemo<ArticleScale>(
    () => ({
      measure: (list) => measurePagesRead(list, reader.pageCount),
      findScrollTop: (list, fraction) => findPagesScrollTop(list, virtualizer, fraction),
    }),
    [reader, virtualizer],
  );
  useArticleScrollTracker(listRef, scale);

  function layOutAgain(change: () => void): void {
    const isKeepingPlace = store.returnFraction !== null;
    const place = isKeepingPlace ? null : placeRef.current;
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
      const isAboveDocument = list.getBoundingClientRect().top > HEADER_HEIGHT;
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
          virtualizer.scrollToOffset(window.scrollY + top + distanceDown - HEADER_HEIGHT);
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
    <Stack className={classes.reader} data-loading={returningTo !== null || undefined}>
      <Group gap="xs" className={classes.toolbar}>
        <PeekToggle isPeeking={isPeeking} onChange={setIsPeeking} />
        <PdfSettings
          settings={reader.settings}
          onChange={(changes) => layOutAgain(() => reader.changeSettings(changes))}
        />
      </Group>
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
              <ReflowedPage
                reader={reader}
                pageIndex={item.index}
                isPeeking={isPeeking}
                onOpenReference={openReference}
              />
            </div>
          ))}
      </div>
      <ReferenceDrawer
        opened={isReferenceOpen}
        reference={reference}
        onClose={() => setIsReferenceOpen(false)}
        onStep={setReference}
        onSeeOriginal={seeOriginalTarget}
      />
      <OriginalPage reader={reader} />
    </Stack>
  );
});

interface PdfArticleProps {
  contents: Uint8Array;
}

export function PdfArticle({ contents }: PdfArticleProps) {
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
  return reader ? <PdfReader reader={reader} /> : <div data-loading hidden />;
}
