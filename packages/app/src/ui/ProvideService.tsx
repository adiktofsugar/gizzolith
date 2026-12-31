import type { Token } from "@needle-di/core";
import { type ReactNode, useContext, useMemo } from "react";
import { ServiceContext, type ServiceSource } from "./hooks.ts";

interface ProvideServiceProps<Service> {
  token: Token<Service>;
  service: NoInfer<Service>;
  children: ReactNode;
}

/**
 * Adds a service for only part of the app, such as a page's own store. A child container can't do this, because it
 * would make its own copies of the shared services.
 */
export function ProvideService<Service>({ token, service, children }: ProvideServiceProps<Service>) {
  const shared = useContext(ServiceContext);
  const services = useMemo<ServiceSource>(
    () => ({
      get<Wanted>(wanted: Token<Wanted>): Wanted {
        const isProvidedHere = (wanted as Token<unknown>) === token;
        if (isProvidedHere) return service as unknown as Wanted;
        if (!shared) throw new Error("ProvideService needs a ServiceContext above it");
        return shared.get(wanted);
      },
    }),
    [shared, token, service],
  );
  return <ServiceContext value={services}>{children}</ServiceContext>;
}
