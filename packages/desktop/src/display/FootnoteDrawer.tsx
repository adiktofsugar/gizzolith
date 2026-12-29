import { Drawer } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./FootnoteDrawer.module.css";

interface FootnoteDrawerProps {
  opened: boolean;
  marker: string;
  onClose: () => void;
  children: ReactNode;
}

export function FootnoteDrawer({ opened, marker, onClose, children }: FootnoteDrawerProps) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="bottom"
      title={`Footnote ${marker}`}
      closeButtonProps={{ "aria-label": "Close footnote" }}
      overlayProps={{ backgroundOpacity: 0.2 }}
      classNames={{ content: classes.drawer, header: classes.header }}
    >
      {children}
    </Drawer>
  );
}
