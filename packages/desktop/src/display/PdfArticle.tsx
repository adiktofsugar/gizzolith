import type { Box, PageImage, Point, ReflowSettings } from "@feed-reader/reader-engine";
import { Group, Input, RangeSlider, SegmentedControl, SimpleGrid, Slider, Stack, Switch, Text } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { useEffect, useMemo, useState } from "react";
import { useService } from "../ui/service-context.ts";
import { useReportedAction } from "../ui/use-reported-action.ts";
import { PageCanvas } from "./PageCanvas.tsx";
import { PageTurner } from "./PageTurner.tsx";
import { type PdfReaderStore, PdfReaderStoreFactory } from "./PdfReaderStore.ts";

// Android's baseline density; the display's scale factor accounts for the rest.
const BASE_DPI = 160;

type NumericSetting = {
  [Name in keyof ReflowSettings]: ReflowSettings[Name] extends number ? Name : never;
}[keyof ReflowSettings];

const SLIDERS: { name: NumericSetting; label: string; min: number; max: number; step: number }[] = [
  { name: "fontSize", label: "Font size", min: 0.2, max: 3, step: 0.05 },
  { name: "pageMargin", label: "Margin", min: 0, max: 1, step: 0.05 },
  { name: "lineSpacing", label: "Line spacing", min: 0.8, max: 2, step: 0.1 },
  { name: "contrast", label: "Contrast", min: 0.8, max: 10, step: 0.2 },
];

const CHOICES: { name: NumericSetting; label: string; options: { label: string; value: number }[] }[] = [
  { name: "maxColumns", label: "Document columns", options: [1, 2, 3].map((value) => ({ label: `${value}`, value })) },
  {
    name: "wordSpacing",
    label: "Word gap",
    options: [
      { label: "Small", value: 0.05 },
      { label: "Auto", value: -0.2 },
      { label: "Large", value: 0.375 },
    ],
  },
  {
    name: "justification",
    label: "Alignment",
    options: [
      { label: "Auto", value: -1 },
      { label: "Left", value: 0 },
      { label: "Full", value: 3 },
    ],
  },
];

const Controls = observer(function Controls({ reader }: { reader: PdfReaderStore }) {
  return (
    <SimpleGrid cols={{ base: 2, md: 3 }} spacing="lg">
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
      <Input.Wrapper label="Keep across">
        <RangeSlider defaultValue={[0, 100]} onChangeEnd={(horizontal) => reader.changeCrop({ horizontal })} />
      </Input.Wrapper>
      <Input.Wrapper label="Keep down">
        <RangeSlider defaultValue={[0, 100]} onChangeEnd={(vertical) => reader.changeCrop({ vertical })} />
      </Input.Wrapper>
      {CHOICES.map(({ name, label, options }) => (
        <Input.Wrapper key={name} label={label}>
          <SegmentedControl
            fullWidth
            aria-label={label}
            data={options.map((option) => ({ label: option.label, value: `${option.value}` }))}
            value={`${reader.settings[name]}`}
            onChange={(value) => reader.changeSettings({ [name]: Number(value) })}
          />
        </Input.Wrapper>
      ))}
    </SimpleGrid>
  );
});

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

function pixelsToPoints(point: Point, image: PageImage): Point {
  return { x: point.x / image.zoom + image.originX, y: point.y / image.zoom + image.originY };
}

const Pages = observer(function Pages({ reader }: { reader: PdfReaderStore }) {
  const { ref, width } = useElementSize();

  useEffect(() => {
    if (width === 0) return;
    const scale = window.devicePixelRatio;
    reader.setScreen({
      width: Math.round(width * scale),
      height: Math.round(window.innerHeight * scale),
      dpi: Math.round(BASE_DPI * scale),
    });
  }, [reader, width]);

  const { result, tapped, isComparing } = reader;
  const original = result?.original;
  const originalImage = useMemo(() => original && toImageData(original), [original]);
  const reflowedImage = useMemo(
    () => result && new ImageData(result.reflowed.pixels, result.reflowed.width, result.reflowed.height),
    [result],
  );

  return (
    <SimpleGrid cols={isComparing ? 2 : 1}>
      <div ref={ref}>
        {reflowedImage && (
          <PageCanvas
            label="Reflowed page"
            image={reflowedImage}
            highlight={isComparing && tapped ? tapped.reflowed : null}
            onTap={(point) => reader.tap("reflowed", point)}
          />
        )}
      </div>
      {original && originalImage && (
        <PageCanvas
          label="Original page"
          image={originalImage}
          highlight={tapped && pointsToPixels(tapped.original, original)}
          onTap={(point) => reader.tap("original", pixelsToPoints(point, original))}
        />
      )}
    </SimpleGrid>
  );
});

const TappedWord = observer(function TappedWord({ reader }: { reader: PdfReaderStore }) {
  const { tapped } = reader;
  const tappedText = tapped && (tapped.text || "no text here in the PDF");
  return <Text role="status">{tappedText ? `Tapped: ${tappedText}` : "Tap a word on either page"}</Text>;
});

const PdfReader = observer(function PdfReader({ reader }: { reader: PdfReaderStore }) {
  function turnTo(pageIndex: number): void {
    reader.goToPage(pageIndex);
    window.scrollTo({ top: 0 });
  }

  return (
    <Stack>
      <Controls reader={reader} />
      <Group justify="space-between">
        <PageTurner pageIndex={reader.pageIndex} pageCount={reader.pageCount} onTurn={turnTo} />
        {reader.isComparing && <TappedWord reader={reader} />}
        <Switch
          label="Compare with original"
          checked={reader.isComparing}
          onChange={(event) => reader.setComparing(event.currentTarget.checked)}
        />
      </Group>
      <Pages reader={reader} />
    </Stack>
  );
});

export function PdfArticle({ contents }: { contents: Uint8Array }) {
  const factory = useService(PdfReaderStoreFactory);
  const [reader, setReader] = useState<PdfReaderStore | null>(null);
  const { run: start } = useReportedAction(async (signal: AbortSignal) => {
    const created = await factory.create();
    if (signal.aborted) return;
    created.open(contents);
    signal.addEventListener("abort", () => created.close());
    setReader(created);
  });

  useEffect(() => {
    const controller = new AbortController();
    start(controller.signal);
    return () => controller.abort();
    // `start` is a new function each render.
  }, [contents, factory]);

  return reader && <PdfReader reader={reader} />;
}
