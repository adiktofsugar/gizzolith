import type { PdfFootnote } from "@feed-reader/reader-engine";
import { Anchor, Button, Group } from "@mantine/core";
import Linkify from "linkify-react";
import type { IntermediateRepresentation, Opts } from "linkifyjs";
import { NewTabOpener } from "../platform/NewTabOpener.ts";
import { useService } from "../ui/hooks.ts";
import { ArticleText } from "./ArticleText.tsx";
import { FootnoteDrawer } from "./FootnoteDrawer.tsx";
import classes from "./PdfFootnoteDrawer.module.css";

interface PdfFootnoteDrawerProps {
  opened: boolean;
  /** Kept after closing, so the text doesn't vanish while the drawer slides away. */
  footnote: PdfFootnote | null;
  onClose: () => void;
  onSeeOriginal: (footnote: PdfFootnote) => void;
}

function isWebAddress(address: string): boolean {
  // Otherwise "utils.py" counts as a site in Paraguay.
  return /^(https?:\/\/|www\.)/i.test(address);
}

export function PdfFootnoteDrawer({ opened, footnote, onClose, onSeeOriginal }: PdfFootnoteDrawerProps) {
  const external = useService(NewTabOpener);

  function renderLink({ attributes, content }: IntermediateRepresentation) {
    const address = String(attributes.href);
    return (
      <Anchor
        key={attributes.key}
        inherit
        href={address}
        onClick={(event) => {
          event.preventDefault();
          external.open(address);
        }}
      >
        {content}
      </Anchor>
    );
  }
  const linkOptions: Opts = { defaultProtocol: "https", validate: isWebAddress, render: renderLink };

  return (
    <FootnoteDrawer opened={opened} marker={footnote?.marker ?? ""} onClose={onClose}>
      {footnote && (
        <>
          <ArticleText>
            <p>
              <Linkify options={linkOptions}>{footnote.note.text}</Linkify>
            </p>
          </ArticleText>
          <Group justify="flex-end" className={classes.actions}>
            <Button variant="default" size="compact-sm" onClick={() => onSeeOriginal(footnote)}>
              See original
            </Button>
          </Group>
        </>
      )}
    </FootnoteDrawer>
  );
}
