import { Button, type ButtonProps, Group, Modal, Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import type { ReactNode } from "react";

interface ConfirmedButtonProps extends Pick<ButtonProps, "variant" | "color" | "disabled" | "leftSection"> {
  name: string;
  question: string;
  confirmName: string;
  action: () => void;
  isRunning: boolean;
  /** What to know before confirming. */
  children: ReactNode;
}

export function ConfirmedButton({
  name,
  question,
  confirmName,
  action,
  isRunning,
  children,
  ...style
}: ConfirmedButtonProps) {
  const [isConfirming, dialog] = useDisclosure(false);

  function confirm(): void {
    dialog.close();
    action();
  }

  return (
    <>
      <Group>
        <Button {...style} loading={isRunning} onClick={dialog.open}>
          {name}
        </Button>
      </Group>
      <Modal opened={isConfirming} onClose={dialog.close} title={question}>
        <Stack>
          {children}
          <Group justify="flex-end">
            <Button variant="default" onClick={dialog.close}>
              Cancel
            </Button>
            <Button color="red" onClick={confirm}>
              {confirmName}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
