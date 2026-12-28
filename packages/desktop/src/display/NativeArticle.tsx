import { EXTERNAL_OPENER } from "@feed-reader/core";
import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/400-italic.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/noto-serif/700-italic.css";
import { Typography } from "@mantine/core";
import type { MouseEvent } from "react";
import { useService } from "../ui/service-context.ts";
import classes from "./NativeArticle.module.css";

/** `html` must already be cleaned. */
export function NativeArticle({ html }: { html: string }) {
  const external = useService(EXTERNAL_OPENER);

  function handleClick(event: MouseEvent): void {
    const isPlainClick = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    const link = (event.target as Element).closest("a[href]");
    const address = link?.getAttribute("href");
    if (!isPlainClick || !address || address.startsWith("#")) return;
    event.preventDefault();
    external.open(address);
  }

  return (
    <Typography className={classes.article} onClick={handleClick}>
      <article dangerouslySetInnerHTML={{ __html: html }} />
    </Typography>
  );
}
