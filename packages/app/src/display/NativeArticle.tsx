import { type MouseEvent, useMemo, useRef, useState } from "react";
import { LinkOpener } from "../platform/LinkOpener.ts";
import { useService } from "../ui/hooks.ts";
import { ELEMENT_SCALE } from "./ArticleScrollTracker.ts";
import { ArticleText } from "./ArticleText.tsx";
import { NoteDrawer } from "./NoteDrawer.tsx";
import { type Footnote, findFootnote } from "./footnotes.ts";
import { useArticleScrollTracker } from "./use-article-scroll-tracker.ts";

interface NativeArticleProps {
  /** Must already be cleaned. */
  html: string;
}

export function NativeArticle({ html }: NativeArticleProps) {
  const external = useService(LinkOpener);
  const articleRef = useRef<HTMLElement>(null);
  useArticleScrollTracker(articleRef, ELEMENT_SCALE);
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
      <ArticleText onClick={handleClick}>
        <article ref={articleRef} dangerouslySetInnerHTML={articleHtml} />
      </ArticleText>
      <NoteDrawer
        opened={isFootnoteOpen}
        title={`Footnote ${footnote?.marker ?? ""}`}
        onClose={() => setIsFootnoteOpen(false)}
      >
        <ArticleText onClick={handleClick}>
          <div dangerouslySetInnerHTML={{ __html: footnote?.html ?? "" }} />
        </ArticleText>
      </NoteDrawer>
    </>
  );
}
