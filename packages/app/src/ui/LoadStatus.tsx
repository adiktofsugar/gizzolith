import { Text } from "@mantine/core";
import { ErrorAlert } from "./ErrorAlert.tsx";

interface LoadStatusProps {
  errorTitle: string;
  error: unknown;
  /** Whether there's something to show already, which a reload or a failure doesn't take away. */
  isLoaded: boolean;
  onRetry: () => void;
}

/** Stands in for data that isn't there yet, and says so when loading it failed. */
export function LoadStatus({ errorTitle, error, isLoaded, onRetry }: LoadStatusProps) {
  if (error !== null) return <ErrorAlert title={errorTitle} error={error} onRetry={onRetry} />;
  return isLoaded ? null : <Text c="dimmed" data-loading>Loading...</Text>;
}
