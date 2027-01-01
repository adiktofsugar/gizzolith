import { Container } from "@needle-di/core";
import { NodeHttpConfig } from "./NodeHttpFetcher.ts";
import { scriptProviders } from "./script-providers.ts";
import { SmallWebWordVectorsUpdater } from "./SmallWebWordVectorsUpdater.ts";

const container = new Container();
container.bindAll(...scriptProviders);
// The model is 30 MB.
container.bind({ provide: NodeHttpConfig, useValue: new NodeHttpConfig({ maxBodyBytes: 100_000_000 }) });
await container.get(SmallWebWordVectorsUpdater).update();
