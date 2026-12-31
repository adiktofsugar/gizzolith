import { Drawer, Group } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./NoteDrawer.module.css";

interface NoteDrawerProps {
  opened: boolean;
  title: string;
  onClose: () => void;
  /** Shown beside the title. */
  controls?: ReactNode;
  children: ReactNode;
}

export function NoteDrawer({ opened, title, onClose, controls, children }: NoteDrawerProps) {
  return (
    <Drawer.Root
      opened={opened}
      onClose={onClose}
      position="bottom"
      classNames={{ content: classes.drawer, header: classes.header }}
    >
      <Drawer.Overlay backgroundOpacity={0.2} />
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>{title}</Drawer.Title>
          <Group gap="xs" wrap="nowrap">
            {controls}
            <Drawer.CloseButton aria-label="Close note" />
          </Group>
        </Drawer.Header>
        <Drawer.Body>{children}</Drawer.Body>
      </Drawer.Content>
    </Drawer.Root>
  );
}
