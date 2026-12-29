import type { ReflowSettings } from "@feed-reader/reader-engine";
import { ActionIcon, Button, Collapse, Input, Popover, SegmentedControl, Slider, Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconChevronDown, IconChevronUp, IconTextSize } from "@tabler/icons-react";
import classes from "./PdfSettings.module.css";

type SettingName = keyof {
  [Name in keyof ReflowSettings as ReflowSettings[Name] extends number ? Name : never]: true;
};

interface SettingDetails {
  name: SettingName;
  label: string;
  description?: string;
}

interface SliderDetails extends SettingDetails {
  min: number;
  max: number;
  step: number;
}

interface ChoiceDetails extends SettingDetails {
  options: { label: string; value: number }[];
}

const SLIDERS: SliderDetails[] = [
  { name: "fontSize", label: "Font size", min: 0.2, max: 3, step: 0.05 },
  { name: "lineSpacing", label: "Line spacing", min: 0.8, max: 2, step: 0.1 },
  { name: "contrast", label: "Contrast", min: 0.8, max: 10, step: 0.2 },
];

const ADVANCED_CHOICES: ChoiceDetails[] = [
  {
    name: "maxColumns",
    label: "Most columns to look for",
    description:
      "Columns in the original are found automatically. Choose 1 if a table or a single column gets split apart, or 3 if a three-column page comes out jumbled.",
    options: [1, 2, 3].map((value) => ({ label: `${value}`, value })),
  },
  {
    name: "justification",
    label: "Alignment",
    description: "Original follows the PDF. Justified stretches lines to the full width.",
    options: [
      { label: "Original", value: -1 },
      { label: "Left", value: 0 },
      { label: "Justified", value: 3 },
    ],
  },
  {
    name: "wordSpacing",
    label: "Word gap",
    description:
      "How wide a gap has to be to count as a space between words. Try another if words are split or run together.",
    options: [
      { label: "Small", value: 0.05 },
      { label: "Auto", value: -0.2 },
      { label: "Large", value: 0.375 },
    ],
  },
];

const ADVANCED_SLIDERS: SliderDetails[] = [
  { name: "pageMargin", label: "Margin", description: "Blank space beside the text.", min: 0, max: 1, step: 0.05 },
];

interface PdfSettingsProps {
  settings: ReflowSettings;
  onChange: (changes: Partial<ReflowSettings>) => void;
}

function SettingSlider({ slider, settings, onChange }: PdfSettingsProps & { slider: SliderDetails }) {
  const { name, label, description, ...range } = slider;
  return (
    <Input.Wrapper label={label} description={description}>
      <Slider
        {...range}
        thumbLabel={label}
        defaultValue={settings[name]}
        onChangeEnd={(value) => onChange({ [name]: value })}
      />
    </Input.Wrapper>
  );
}

function SettingChoice({ choice, settings, onChange }: PdfSettingsProps & { choice: ChoiceDetails }) {
  const { name, label, description, options } = choice;
  return (
    <Input.Wrapper label={label} description={description}>
      <SegmentedControl
        fullWidth
        mt={4}
        aria-label={label}
        data={options.map((option) => ({ label: option.label, value: `${option.value}` }))}
        value={`${settings[name]}`}
        onChange={(value) => onChange({ [name]: Number(value) })}
      />
    </Input.Wrapper>
  );
}

export function PdfSettings({ settings, onChange }: PdfSettingsProps) {
  const [isAdvancedOpen, { toggle: toggleAdvanced }] = useDisclosure(false);
  const AdvancedIcon = isAdvancedOpen ? IconChevronUp : IconChevronDown;
  return (
    <Popover position="bottom-end" width={320} withinPortal={false} middlewares={{ shift: true, size: true }}>
      <Popover.Target>
        <ActionIcon variant="default" size="lg" aria-label="Text settings" title="Text settings">
          <IconTextSize size={20} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown className={classes.dropdown}>
        <Stack>
          {SLIDERS.map((slider) => (
            <SettingSlider key={slider.name} slider={slider} settings={settings} onChange={onChange} />
          ))}
          <Button
            variant="subtle"
            size="compact-sm"
            aria-expanded={isAdvancedOpen}
            rightSection={<AdvancedIcon size={14} />}
            onClick={toggleAdvanced}
          >
            Advanced
          </Button>
          <Collapse expanded={isAdvancedOpen}>
            <Stack>
              {ADVANCED_CHOICES.map((choice) => (
                <SettingChoice key={choice.name} choice={choice} settings={settings} onChange={onChange} />
              ))}
              {ADVANCED_SLIDERS.map((slider) => (
                <SettingSlider key={slider.name} slider={slider} settings={settings} onChange={onChange} />
              ))}
            </Stack>
          </Collapse>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
