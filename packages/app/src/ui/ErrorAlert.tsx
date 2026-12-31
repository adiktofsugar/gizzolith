import { describeError } from "@feed-reader/core";
import { Alert, Button, Stack } from "@mantine/core";

interface ErrorAlertProps {
  title: string;
  /** Nothing is shown while this is null. */
  error: unknown;
  onRetry?: () => void;
  onClose?: () => void;
}

export function ErrorAlert({ title, error, onRetry, onClose }: ErrorAlertProps) {
  if (error === null) return null;
  return (
    <Alert
      color="red"
      title={title}
      withCloseButton={onClose !== undefined}
      closeButtonLabel="Dismiss"
      onClose={onClose}
    >
      <Stack gap="xs" align="flex-start">
        {describeError(error)}
        {onRetry && (
          <Button variant="default" size="xs" onClick={onRetry}>
            Try again
          </Button>
        )}
      </Stack>
    </Alert>
  );
}
