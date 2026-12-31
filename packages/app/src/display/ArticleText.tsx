import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/400-italic.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/noto-serif/700-italic.css";
import { Typography } from "@mantine/core";
import type { MouseEventHandler, ReactNode } from "react";
import classes from "./ArticleText.module.css";

interface ArticleTextProps {
  onClick?: MouseEventHandler;
  children: ReactNode;
}

export function ArticleText({ onClick, children }: ArticleTextProps) {
  return (
    <Typography className={classes.article} onClick={onClick}>
      {children}
    </Typography>
  );
}
