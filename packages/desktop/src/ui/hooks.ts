import { describeError } from "@feed-reader/core";
import { notifications } from "@mantine/notifications";
import type { Token } from "@needle-di/core";
import { createContext, useContext, useState } from "react";

export interface ServiceSource {
  get<Service>(token: Token<Service>): Service;
}

export const ServiceContext = createContext<ServiceSource | null>(null);

export function useService<Service>(token: Token<Service>): Service {
  const services = useContext(ServiceContext);
  if (!services) throw new Error("useService needs a ServiceContext above it");
  return services.get(token);
}

export function reportError(error: unknown): void {
  notifications.show({ color: "red", message: describeError(error) });
}

/** Runs an async action from an event handler, showing a notification if it fails. */
export function useReportedAction<Args extends unknown[]>(action: (...args: Args) => Promise<unknown>) {
  const [isRunning, setIsRunning] = useState(false);

  async function perform(args: Args): Promise<void> {
    setIsRunning(true);
    try {
      await action(...args);
    } catch (error) {
      reportError(error);
    } finally {
      setIsRunning(false);
    }
  }

  return { isRunning, run: (...args: Args) => void perform(args) };
}
