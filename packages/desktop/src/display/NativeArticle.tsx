import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/400-italic.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/noto-serif/700-italic.css";
import { Drawer, Typography } from "@mantine/core";
import { type MouseEvent, useMemo, useRef, useState } from "react";
import { NewTabOpener } from "../platform/NewTabOpener.ts";
import { useService } from "../ui/hooks.ts";
import { type Footnote, findFootnote } from "./footnotes.ts";
import classes from "./NativeArticle.module.css";

/** `html` must already be cleaned. */
export function NativeArticle({ html }: { html: string }) {
  const external = useService(NewTabOpener);
  const articleRef = useRef<HTMLElement>(null);
  // Kept after closing, so the text doesn't vanish while the drawer slides away.
  const [footnote, setFootnote] = useState<Footnote | null>(null);
  const [isFootnoteOpen, setIsFootnoteOpen] = useState(false);
  // React rebuilds the whole article, restarting its media, whenever this object changes.
  const articleHtml = useMemo(() => ({ __html: html }), [html]);

  function handleClick(event: MouseEvent): void {
    const isPlainClick = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    const link = (event.target as Element).closest("a[href]");
    const address = link?.getAttribute("href");
    if (!isPlainClick || !address) return;
    if (!address.startsWith("#")) {
      event.preventDefault();
      external.open(address);
      return;
    }

    const found = articleRef.current && findFootnote(articleRef.current, address);
    if (found) {
      event.preventDefault();
      setFootnote(found);
    }
    setIsFootnoteOpen(found !== null);
  }

  return (
    <>
      <Typography className={classes.article} onClick={handleClick}>
        <article ref={articleRef} dangerouslySetInnerHTML={articleHtml} />
      </Typography>
      <Drawer
        opened={isFootnoteOpen}
        onClose={() => setIsFootnoteOpen(false)}
        position="bottom"
        title={`Footnote ${footnote?.marker ?? ""}`}
        closeButtonProps={{ "aria-label": "Close footnote" }}
        overlayProps={{ backgroundOpacity: 0.2 }}
        classNames={{ content: classes.footnoteDrawer, header: classes.footnoteHeader }}
      >
        <Typography className={classes.article} onClick={handleClick}>
          <div dangerouslySetInnerHTML={{ __html: footnote?.html ?? "" }} />
        </Typography>
      </Drawer>
    </>
  );
}
