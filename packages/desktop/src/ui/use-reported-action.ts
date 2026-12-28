import { describeError } from "@feed-reader/core";
import { notifications } from "@mantine/notifications";
import { useState } from "react";

/** Runs an async action from an event handler, showing a notification if it fails. */
export function useReportedAction<Args extends unknown[]>(action: (...args: Args) => Promise<unknown>) {
  const [isRunning, setIsRunning] = useState(false);

  async function perform(args: Args): Promise<void> {
    setIsRunning(true);
    try {
      await action(...args);
    } catch (error) {
      notifications.show({ color: "red", message: describeError(error) });
    } finally {
      setIsRunning(false);
    }
  }

  return { isRunning, run: (...args: Args) => void perform(args) };
}
