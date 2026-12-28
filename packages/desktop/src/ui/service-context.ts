import type { Token } from "@needle-di/core";
import { createContext, useContext } from "react";

export interface ServiceSource {
  get<Service>(token: Token<Service>): Service;
}

export const ServiceContext = createContext<ServiceSource | null>(null);

export function useService<Service>(token: Token<Service>): Service {
  const services = useContext(ServiceContext);
  if (!services) throw new Error("useService needs a ServiceContext above it");
  return services.get(token);
}
