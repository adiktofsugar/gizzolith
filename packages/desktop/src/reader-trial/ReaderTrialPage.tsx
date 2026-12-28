import type { Box, PageImage, Point, ReflowSettings } from "@feed-reader/reader-engine";
import {
  Anchor,
  Button,
  Container,
  FileButton,
  Group,
  Input,
  RangeSlider,
  SegmentedControl,
  SimpleGrid,
  Slider,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { observer } from "mobx-react-lite";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useService } from "../ui/service-context.ts";
import { useReportedAction } from "../ui/use-reported-action.ts";
import { PageCanvas } from "./PageCanvas.tsx";
import { ReaderTrial } from "./reader-trial.ts";

const SAMPLES = [
  { name: "Two-column paper", address: "https://arxiv.org/pdf/1512.03385" },
  { name: "Scanned article", address: "https://archive.org/download/jstor-1412159/1412159.pdf" },
];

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

const Controls = observer(function Controls() {
  const trial = useService(ReaderTrial);
  return (
    <SimpleGrid cols={{ base: 2, md: 3 }} spacing="lg">
      {SLIDERS.map(({ name, label, ...range }) => (
        <Input.Wrapper key={name} label={label}>
          <Slider
            {...range}
            thumbLabel={label}
            defaultValue={trial.settings[name]}
            onChangeEnd={(value) => trial.changeSettings({ [name]: value })}
          />
        </Input.Wrapper>
      ))}
      <Input.Wrapper label="Keep across">
        <RangeSlider defaultValue={[0, 100]} onChangeEnd={(horizontal) => trial.changeCrop({ horizontal })} />
      </Input.Wrapper>
      <Input.Wrapper label="Keep down">
        <RangeSlider defaultValue={[0, 100]} onChangeEnd={(vertical) => trial.changeCrop({ vertical })} />
      </Input.Wrapper>
      {CHOICES.map(({ name, label, options }) => (
        <Input.Wrapper key={name} label={label}>
          <SegmentedControl
            fullWidth
            aria-label={label}
            data={options.map((option) => ({ label: option.label, value: `${option.value}` }))}
            value={`${trial.settings[name]}`}
            onChange={(value) => trial.changeSettings({ [name]: Number(value) })}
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

const Comparison = observer(function Comparison() {
  const trial = useService(ReaderTrial);
  const { ref, width } = useElementSize();

  useEffect(() => {
    if (width === 0) return;
    const scale = window.devicePixelRatio;
    trial.setScreen({
      width: Math.round(width * scale),
      height: Math.round(window.innerHeight * scale),
      dpi: Math.round(BASE_DPI * scale),
    });
  }, [trial, width]);

  const { result, tapped } = trial;
  const originalImage = useMemo(() => result && toImageData(result.original), [result]);
  const reflowedImage = useMemo(
    () => result && new ImageData(result.reflowed.pixels, result.reflowed.width, result.reflowed.height),
    [result],
  );

  return (
    <SimpleGrid cols={2}>
      <div ref={ref}>
        {reflowedImage && (
          <PageCanvas
            label="Reflowed page"
            image={reflowedImage}
            highlight={tapped && tapped.reflowed}
            onTap={(point) => trial.tap("reflowed", point)}
          />
        )}
      </div>
      <div>
        {result && originalImage && (
          <PageCanvas
            label="Original page"
            image={originalImage}
            highlight={tapped && pointsToPixels(tapped.original, result.original)}
            onTap={(point) => trial.tap("original", pixelsToPoints(point, result.original))}
          />
        )}
      </div>
    </SimpleGrid>
  );
});

const PageStatus = observer(function PageStatus() {
  const trial = useService(ReaderTrial);
  const { result, tapped } = trial;
  if (!result) return <Text c="dimmed">Open a PDF to compare it with its reflowed version.</Text>;

  const renderTime = Math.round(result.renderMilliseconds);
  const reflowTime = Math.round(result.reflowMilliseconds);
  const tappedText = tapped && (tapped.text || "no text here in the PDF");
  return (
    <Group justify="space-between">
      <Group gap="xs">
        <Button variant="default" disabled={trial.pageIndex === 0} onClick={() => trial.goToPage(trial.pageIndex - 1)}>
          Previous
        </Button>
        <Text>
          Page {trial.pageIndex + 1} of {trial.pageCount}
        </Text>
        <Button
          variant="default"
          disabled={trial.pageIndex === trial.pageCount - 1}
          onClick={() => trial.goToPage(trial.pageIndex + 1)}
        >
          Next
        </Button>
      </Group>
      <Text role="status">{tappedText ? `Tapped: ${tappedText}` : "Tap a word on either page"}</Text>
      <Text c="dimmed">
        Render {renderTime} ms, reflow {reflowTime} ms
      </Text>
    </Group>
  );
});

function OpenPdf() {
  const trial = useService(ReaderTrial);
  const [address, setAddress] = useState("");
  const openAddress = useReportedAction((target: string) => trial.openAddress(target));
  const openFile = useReportedAction(async (file: File) => trial.open(new Uint8Array(await file.arrayBuffer())));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    openAddress.run(address);
  };

  return (
    <Group component="form" onSubmit={handleSubmit}>
      <Anchor component={Link} to="/">
        Back to posts
      </Anchor>
      <TextInput
        type="url"
        required
        aria-label="PDF address"
        placeholder="PDF address"
        flex={1}
        value={address}
        onChange={(event) => setAddress(event.currentTarget.value)}
      />
      <Button type="submit">Open</Button>
      <FileButton accept="application/pdf" onChange={(file) => file && openFile.run(file)}>
        {(props) => (
          <Button variant="default" {...props}>
            Choose file
          </Button>
        )}
      </FileButton>
      {SAMPLES.map((sample) => (
        <Button key={sample.name} variant="default" onClick={() => openAddress.run(sample.address)}>
          {sample.name}
        </Button>
      ))}
    </Group>
  );
}

export function ReaderTrialPage() {
  return (
    <Container fluid py="md">
      <Stack>
        <OpenPdf />
        <Controls />
        <PageStatus />
        <Comparison />
      </Stack>
    </Container>
  );
}
