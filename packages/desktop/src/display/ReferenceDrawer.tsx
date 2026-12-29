import type { Mention, ReferenceTarget } from "@feed-reader/pdf-references";
import { ActionIcon, Anchor, Button, Group } from "@mantine/core";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { NewTabOpener } from "../platform/NewTabOpener.ts";
import { useService } from "../ui/hooks.ts";
import { ArticleText } from "./ArticleText.tsx";
import { NoteDrawer } from "./NoteDrawer.tsx";
import classes from "./ReferenceDrawer.module.css";

/** One of the things a mention refers to. */
export interface OpenReference {
  mention: Mention;
  targetIndex: number;
}

interface ReferenceDrawerProps {
  opened: boolean;
  /** Kept after closing, so the text doesn't vanish while the drawer slides away. */
  reference: OpenReference | null;
  onClose: () => void;
  onStep: (reference: OpenReference) => void;
  onSeeOriginal: (reference: OpenReference) => void;
}

export function describeReference({ mention, targetIndex }: OpenReference): string {
  const label = mention.targets[targetIndex]?.label;
  // A caption's label already says what it is, like "Table 2".
  if (mention.kind === "figure") return label ?? mention.text;
  const kind = mention.kind === "footnote" ? "Footnote" : "Reference";
  return label ? `${kind} ${label}` : kind;
}

function TargetText({ target }: { target: ReferenceTarget }) {
  const external = useService(NewTabOpener);
  const parts: ReactNode[] = [];
  let end = 0;
  for (const link of target.links) {
    parts.push(target.text.slice(end, link.start));
    parts.push(
      <Anchor
        key={link.start}
        inherit
        href={link.url}
        onClick={(event) => {
          event.preventDefault();
          external.open(link.url);
        }}
      >
        {target.text.slice(link.start, link.end)}
      </Anchor>,
    );
    end = link.end;
  }
  parts.push(target.text.slice(end));
  return <p>{parts}</p>;
}

interface StepButtonsProps {
  reference: OpenReference;
  onStep: (reference: OpenReference) => void;
}

function StepButtons({ reference: { mention, targetIndex }, onStep }: StepButtonsProps) {
  const lastIndex = mention.targets.length - 1;
  return (
    <>
      <ActionIcon
        variant="default"
        size="lg"
        aria-label="Previous reference"
        disabled={targetIndex === 0}
        onClick={() => onStep({ mention, targetIndex: targetIndex - 1 })}
      >
        <IconChevronLeft size={20} />
      </ActionIcon>
      <ActionIcon
        variant="default"
        size="lg"
        aria-label="Next reference"
        disabled={targetIndex === lastIndex}
        onClick={() => onStep({ mention, targetIndex: targetIndex + 1 })}
      >
        <IconChevronRight size={20} />
      </ActionIcon>
    </>
  );
}

export function ReferenceDrawer({ opened, reference, onClose, onStep, onSeeOriginal }: ReferenceDrawerProps) {
  const targets = reference?.mention.targets ?? [];
  const hasSeveral = targets.length > 1;
  const position = reference && hasSeveral ? ` (${reference.targetIndex + 1} of ${targets.length})` : "";
  const title = reference ? describeReference(reference) + position : "";
  return (
    <NoteDrawer
      opened={opened}
      title={title}
      onClose={onClose}
      controls={reference && hasSeveral && <StepButtons reference={reference} onStep={onStep} />}
    >
      {reference && (
        <>
          <ArticleText>
            <div className={classes.targets}>
              {targets.map((target, index) => (
                <div key={index} className={classes.target} data-hidden={index !== reference.targetIndex || undefined}>
                  <TargetText target={target} />
                </div>
              ))}
            </div>
          </ArticleText>
          <Group justify="flex-end" className={classes.actions}>
            <Button variant="default" size="compact-sm" onClick={() => onSeeOriginal(reference)}>
              See original
            </Button>
          </Group>
        </>
      )}
    </NoteDrawer>
  );
}
