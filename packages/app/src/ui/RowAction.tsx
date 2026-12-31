import { ActionIcon, type ActionIconProps, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";

interface RowActionProps extends Pick<ActionIconProps, "variant" | "color" | "size"> {
  name: string;
  postTitle: string;
  isDisabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** An icon that acts on one post in a list, and says what it does on hover. */
export function RowAction({ name, postTitle, isDisabled = false, onClick, children, ...style }: RowActionProps) {
  return (
    <Tooltip label={name}>
      <ActionIcon
        {...style}
        aria-label={`${name}: ${postTitle}`}
        // Browsers send no hover events to a button with the real attribute, so its label would never show.
        aria-disabled={isDisabled}
        data-disabled={isDisabled || undefined}
        onClick={() => {
          if (!isDisabled) onClick();
        }}
      >
        {children}
      </ActionIcon>
    </Tooltip>
  );
}
