import { Container } from "@needle-di/core";
import { expect, it } from "vitest";
import { NodeHttpConfig } from "../NodeHttpFetcher.ts";
import { scriptProviders } from "../script-providers.ts";
import { SmallWebUpdater } from "../SmallWebUpdater.ts";
import { SmallWebWordVectorsUpdater } from "../SmallWebWordVectorsUpdater.ts";

it.each([SmallWebUpdater, SmallWebWordVectorsUpdater])("provides what %o needs", (updater) => {
  const container = new Container();
  container.bindAll(...scriptProviders);
  container.bind({ provide: NodeHttpConfig, useValue: new NodeHttpConfig({ maxBodyBytes: 1 }) });
  expect(container.get<object>(updater)).toBeInstanceOf(updater);
});
