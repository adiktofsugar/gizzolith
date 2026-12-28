import type { Token } from "@needle-di/core";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { ServiceContext, type ServiceSource } from "../src/ui/service-context.ts";

type ServiceMap = Map<Token<unknown>, unknown>;

class MockServices implements ServiceSource {
  constructor(private readonly services: ServiceMap) {}

  get<Service>(token: Token<Service>): Service {
    if (!this.services.has(token)) {
      const name = typeof token === "function" ? token.name : String(token);
      throw new Error(`This test doesn't provide ${name}`);
    }
    return this.services.get(token) as Service;
  }
}

interface MockServiceProviderProps {
  services: ServiceMap;
  path?: string;
  children: ReactNode;
}

/** Supplies only the services a test lists, plus the Mantine and router contexts components expect. */
export function MockServiceProvider({ services, path = "/", children }: MockServiceProviderProps) {
  return (
    <MantineProvider env="test">
      <Notifications />
      <MemoryRouter initialEntries={[path]}>
        <ServiceContext value={new MockServices(services)}>{children}</ServiceContext>
      </MemoryRouter>
    </MantineProvider>
  );
}
