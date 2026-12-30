import { Button, type ButtonProps, Group, Modal, Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import type { ReactNode } from "react";
import { useReportedAction } from "../ui/hooks.ts";

interface ConfirmedButtonProps extends Pick<ButtonProps, "variant" | "color" | "disabled" | "leftSection"> {
  name: string;
  question: string;
  confirmName: string;
  action: () => Promise<void>;
  /** What to know before confirming. */
  children: ReactNode;
}

export function ConfirmedButton({ name, question, confirmName, action, children, ...style }: ConfirmedButtonProps) {
  const [isConfirming, dialog] = useDisclosure(false);
  const perform = useReportedAction(async () => {
    dialog.close();
    await action();
  });
  return (
    <>
      <Group>
        <Button {...style} loading={perform.isRunning} onClick={dialog.open}>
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
            <Button color="red" onClick={() => perform.run()}>
              {confirmName}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
